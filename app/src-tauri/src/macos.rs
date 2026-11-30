// SPDX-License-Identifier: MIT
//! macOS pasteboard, front app and Accessibility, through AppKit.

use std::ffi::c_void;
use std::process::Command;
use std::sync::atomic::{AtomicIsize, Ordering};

use objc2::rc::Retained;
use objc2::runtime::ProtocolObject;
use objc2_app_kit::{
    NSPasteboard, NSPasteboardTypeFileURL, NSPasteboardTypeHTML, NSPasteboardTypeRTF, NSPasteboardTypeString,
    NSPasteboardWriting, NSWorkspace,
};
use objc2::AllocAnyThread;
use objc2_foundation::{NSArray, NSData, NSDictionary, NSLocale, NSString, NSURL};
use objc2_vision::{VNImageRequestHandler, VNRecognizeTextRequest, VNRequest, VNRequestTextRecognitionLevel};

use crate::clipboard::{PasteContent, Snapshot, Source};
use crate::settings::SourceApp;

/// The key held with V to paste.
pub const PASTE_MODIFIER: enigo::Key = enigo::Key::Meta;

/// Change count of the pasteboard right after Pastille itself wrote to it.
static OWN_CHANGE: AtomicIsize = AtomicIsize::new(-1);

const ACCESSIBILITY_PANE: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility";

/// The page Chromium browsers (Chrome, Arc, Edge, Brave) record next to a copied text.
const CHROMIUM_SOURCE_URL: &str = "org.chromium.source-url";
/// The title Safari and others record next to a copied link.
const URL_NAME: &str = "public.url-name";

/// The languages Apple Vision reads, most likely first.
const OCR_LANGUAGES: [&str; 2] = ["fr-FR", "en-US"];

type CFTypeRef = *const c_void;

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrusted() -> bool;
    fn AXUIElementCreateApplication(pid: i32) -> CFTypeRef;
    fn AXUIElementCopyAttributeValue(element: CFTypeRef, attribute: CFTypeRef, value: *mut CFTypeRef) -> i32;
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFRelease(cf: CFTypeRef);
}

/// An attribute of an Accessibility element, owned by the caller (null when absent).
fn ax_copy(element: CFTypeRef, name: &str) -> CFTypeRef {
    let attribute = NSString::from_str(name);
    let mut value: CFTypeRef = std::ptr::null();
    // SAFETY: NSString is toll-free bridged to CFString; `element` is a live AXUIElement and
    // `value` receives a +1 reference that the caller releases.
    let status = unsafe { AXUIElementCopyAttributeValue(element, Retained::as_ptr(&attribute).cast(), &mut value) };
    if status == 0 { value } else { std::ptr::null() }
}

/// The title of the front window of an app, read through Accessibility when it is allowed.
fn window_title(pid: i32) -> Option<String> {
    if !accessibility_trusted() {
        return None;
    }
    // SAFETY: creating an AXUIElement for a pid has no precondition; it is released below.
    let app = unsafe { AXUIElementCreateApplication(pid) };
    if app.is_null() {
        return None;
    }
    let window = ax_copy(app, "AXFocusedWindow");
    let title = if window.is_null() {
        None
    } else {
        let value = ax_copy(window, "AXTitle");
        // SAFETY: AXTitle is a CFString, toll-free bridged to NSString; read before release.
        let text = (!value.is_null()).then(|| unsafe { &*value.cast::<NSString>() }.to_string());
        if !value.is_null() {
            unsafe { CFRelease(value) };
        }
        unsafe { CFRelease(window) };
        text
    };
    unsafe { CFRelease(app) };
    title.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

/// Whether macOS lets Pastille press keys in other apps. Asks nothing, shows nothing.
pub fn accessibility_trusted() -> bool {
    // SAFETY: AXIsProcessTrusted takes no argument and only reads the process's TCC state.
    unsafe { AXIsProcessTrusted() }
}

pub fn open_accessibility_settings() -> Result<(), String> {
    Command::new("open").arg(ACCESSIBILITY_PANE).status().map_err(|e| e.to_string()).map(|_| ())
}

/// Which engine reads the text of images: Apple Vision, built into macOS.
pub fn ocr_engine() -> &'static str {
    "vision"
}

/// The text of an image, read on this Mac by Apple Vision: one line per line of text, in reading
/// order. Empty when there is none or the image cannot be read.
pub fn recognize_text(png: &[u8]) -> String {
    objc2::rc::autoreleasepool(|_| {
        let request = VNRecognizeTextRequest::new();
        request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
        request.setUsesLanguageCorrection(true);
        let langs = OCR_LANGUAGES.map(NSString::from_str);
        request.setRecognitionLanguages(&NSArray::from_retained_slice(&langs));
        let handler = VNImageRequestHandler::initWithData_options(
            VNImageRequestHandler::alloc(),
            &NSData::with_bytes(png),
            &NSDictionary::new(),
        );
        let generic: &VNRequest = &request;
        if handler.performRequests_error(&NSArray::from_slice(&[generic])).is_err() {
            return String::new();
        }
        let Some(results) = request.results() else { return String::new() };
        results
            .iter()
            .filter_map(|o| o.topCandidates(1).firstObject().map(|t| t.string().to_string()))
            .map(|line| line.trim().to_string())
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n")
    })
}

/// The languages chosen in System Settings, most preferred first (e.g. "fr-FR").
pub fn preferred_languages() -> Vec<String> {
    NSLocale::preferredLanguages().iter().map(|l| l.to_string()).collect()
}

/// The app in front, and its process id for its window title.
fn front_app() -> Option<(SourceApp, i32)> {
    let app = NSWorkspace::sharedWorkspace().frontmostApplication()?;
    let bundle = app.bundleIdentifier()?.to_string();
    let name = app.localizedName().map(|n| n.to_string()).unwrap_or_else(|| bundle.clone());
    Some((SourceApp { name, bundle }, app.processIdentifier()))
}

/// The page and title the pasteboard itself records next to the copy, if any.
fn pasteboard_source(pb: &NSPasteboard, types: &[String]) -> Source {
    let read = |name: &str| {
        types.iter().any(|t| t == name).then(|| pb.stringForType(&NSString::from_str(name))).flatten()
            .map(|s| s.to_string().trim().to_owned())
            .filter(|s| !s.is_empty())
    };
    let url = read(CHROMIUM_SOURCE_URL).filter(|u| u.starts_with("https://") || u.starts_with("http://"));
    Source { url, title: read(URL_NAME) }
}

fn file_paths(pb: &NSPasteboard) -> Vec<String> {
    let Some(items) = pb.pasteboardItems() else { return Vec::new() };
    // SAFETY: NSPasteboardTypeFileURL is an immutable AppKit constant.
    let file_type = unsafe { NSPasteboardTypeFileURL };
    items
        .iter()
        .filter_map(|item| item.stringForType(file_type))
        .filter_map(|url| NSURL::URLWithString(&url))
        .filter_map(|url| url.path())
        .map(|p| p.to_string())
        .collect()
}

/// What the pasteboard holds besides plain text, and who put it there.
pub fn snapshot() -> Snapshot {
    snapshot_of(&NSPasteboard::generalPasteboard())
}

fn snapshot_of(pb: &NSPasteboard) -> Snapshot {
    let change = pb.changeCount();
    let types: Vec<String> = pb.types().map(|t| t.iter().map(|s| s.to_string()).collect()).unwrap_or_default();
    let has = |name: &str| types.iter().any(|t| t == name);
    // SAFETY: the NSPasteboardType constants are immutable AppKit statics.
    let (html_type, rtf_type) = unsafe { (NSPasteboardTypeHTML, NSPasteboardTypeRTF) };
    let html = if has("public.html") { pb.stringForType(html_type).map(|s| s.to_string()) } else { None };
    let rtf = if has("public.rtf") {
        pb.dataForType(rtf_type).map(|d| String::from_utf8_lossy(&d.to_vec()).into_owned())
    } else {
        None
    };
    let files = if has("public.file-url") { file_paths(pb) } else { Vec::new() };
    let front = front_app();
    let mut source = pasteboard_source(pb, &types);
    if source.title.is_none() {
        source.title = front.as_ref().and_then(|(_, pid)| window_title(*pid));
    }
    let own = change == OWN_CHANGE.load(Ordering::SeqCst);
    Snapshot { own, types, app: front.map(|(app, _)| app), html, rtf, files, source: source.known() }
}

/// Puts an image on the pasteboard, as Pastille's own.
pub fn write_image(image: arboard::ImageData) -> Result<(), String> {
    arboard::Clipboard::new().and_then(|mut cb| cb.set_image(image)).map_err(|e| e.to_string())?;
    mark_own();
    Ok(())
}

/// Remembers that the current pasteboard content is Pastille's own, so it is not recorded again.
fn mark_own() {
    OWN_CHANGE.store(NSPasteboard::generalPasteboard().changeCount(), Ordering::SeqCst);
}

fn write_files(pb: &NSPasteboard, files: &[String]) -> Result<(), String> {
    let urls: Vec<Retained<ProtocolObject<dyn NSPasteboardWriting>>> = files
        .iter()
        .map(|p| ProtocolObject::from_retained(NSURL::fileURLWithPath(&NSString::from_str(p))))
        .collect();
    if pb.writeObjects(&NSArray::from_retained_slice(&urls)) { Ok(()) } else { Err("could not write the files".into()) }
}

/// Writes text with its HTML and RTF forms, or files, in one pasteboard change.
pub fn write(content: &PasteContent) -> Result<(), String> {
    write_to(&NSPasteboard::generalPasteboard(), content)
}

fn write_to(pb: &NSPasteboard, content: &PasteContent) -> Result<(), String> {
    // Marked as Pastille's own before anything is written, so the watcher never sees it as new.
    OWN_CHANGE.store(pb.clearContents(), Ordering::SeqCst);
    match content.files.as_deref() {
        Some(files) if !files.is_empty() => write_files(pb, files)?,
        _ => {
            // SAFETY: the NSPasteboardType constants are immutable AppKit statics.
            let (string_type, html_type, rtf_type) =
                unsafe { (NSPasteboardTypeString, NSPasteboardTypeHTML, NSPasteboardTypeRTF) };
            if !pb.setString_forType(&NSString::from_str(&content.text), string_type) {
                return Err("could not write the text".into());
            }
            if let Some(html) = &content.html {
                pb.setString_forType(&NSString::from_str(html), html_type);
            }
            if let Some(rtf) = &content.rtf {
                pb.setData_forType(Some(&NSData::with_bytes(rtf.as_bytes())), rtf_type);
            }
        }
    }
    Ok(())
}

/// These tests use a private pasteboard of their own: no window, no key, and the user's clipboard
/// is never touched.
#[cfg(test)]
mod tests {
    use super::*;
    use crate::clipboard::{refusal, CaptureRules, Ignored};

    /// A pasteboard of the test's own; macOS discards it when the test process ends.
    struct Private(Retained<NSPasteboard>);

    impl Private {
        fn new() -> Self {
            Self(NSPasteboard::pasteboardWithUniqueName())
        }
    }

    fn text(s: &str) -> PasteContent {
        PasteContent { text: s.into(), ..PasteContent::default() }
    }

    #[test]
    fn apple_vision_reads_the_text_of_an_image_line_by_line() {
        let png = include_bytes!("../tests/fixtures/ocr-text.png");
        let text = recognize_text(png);
        let lines: Vec<&str> = text.lines().collect();
        assert_eq!(lines.len(), 2, "{text:?}");
        assert!(lines[0].contains("Facture") && lines[0].contains("2026-118"), "{text:?}");
        assert!(lines[1].contains("novembre"), "{text:?}");
    }

    #[test]
    fn an_unreadable_image_gives_no_text() {
        assert_eq!(recognize_text(b"not an image"), "");
    }

    #[test]
    fn the_system_lists_its_preferred_languages() {
        let langs = preferred_languages();
        assert!(!langs.is_empty());
        assert!(langs.iter().all(|l| l.chars().next().is_some_and(|c| c.is_ascii_lowercase())), "{langs:?}");
    }

    #[test]
    fn a_password_manager_copy_is_refused() {
        let pb = Private::new();
        pb.0.clearContents();
        // SAFETY: NSPasteboardTypeString is an immutable AppKit constant.
        pb.0.setString_forType(&NSString::from_str("hunter2"), unsafe { NSPasteboardTypeString });
        pb.0.setString_forType(&NSString::from_str(""), &NSString::from_str("org.nspasteboard.ConcealedType"));
        assert_eq!(refusal(&snapshot_of(&pb.0), &CaptureRules::default()), Some(Ignored::Secret));
    }

    #[test]
    fn rich_text_keeps_its_html_and_rtf_and_is_marked_as_own() {
        let pb = Private::new();
        let content = PasteContent {
            html: Some("<b>Bold</b> words".into()),
            rtf: Some("{\\rtf1\\ansi {\\b Bold} words}".into()),
            ..text("Bold words")
        };
        write_to(&pb.0, &content).unwrap();
        let snap = snapshot_of(&pb.0);
        assert_eq!(snap.html.as_deref(), Some("<b>Bold</b> words"));
        assert_eq!(snap.rtf, content.rtf);
        assert!(snap.own, "what Pastille writes is not recorded again");
        // SAFETY: NSPasteboardTypeString is an immutable AppKit constant.
        let plain = pb.0.stringForType(unsafe { NSPasteboardTypeString }).map(|s| s.to_string());
        assert_eq!(plain.as_deref(), Some("Bold words"));
    }

    #[test]
    fn files_go_back_as_files() {
        let pb = Private::new();
        let file = std::env::temp_dir().join(format!("pastille-file-{}.txt", std::process::id()));
        std::fs::write(&file, "x").unwrap();
        let path = file.to_string_lossy().into_owned();
        write_to(&pb.0, &PasteContent { files: Some(vec![path.clone()]), ..text("a.txt") }).unwrap();
        let back: Vec<String> = snapshot_of(&pb.0).files.iter()
            .map(|p| std::fs::canonicalize(p).unwrap().to_string_lossy().into_owned()).collect();
        assert_eq!(back, vec![std::fs::canonicalize(&file).unwrap().to_string_lossy().into_owned()]);
        std::fs::remove_file(file).unwrap();
    }

    #[test]
    fn plain_text_has_no_formats() {
        let pb = Private::new();
        write_to(&pb.0, &text("just text")).unwrap();
        let snap = snapshot_of(&pb.0);
        assert!(snap.html.is_none() && snap.rtf.is_none() && snap.files.is_empty());
        assert_eq!(refusal(&snap, &CaptureRules::default()), None);
    }

    #[test]
    fn a_browser_copy_keeps_its_page() {
        let pb = Private::new();
        pb.0.clearContents();
        // SAFETY: NSPasteboardTypeString is an immutable AppKit constant.
        pb.0.setString_forType(&NSString::from_str("some words"), unsafe { NSPasteboardTypeString });
        pb.0.setString_forType(&NSString::from_str("https://example.org/page"), &NSString::from_str(CHROMIUM_SOURCE_URL));
        let source = snapshot_of(&pb.0).source.expect("a source");
        assert_eq!(source.url.as_deref(), Some("https://example.org/page"));
        pb.0.clearContents();
        pb.0.setString_forType(&NSString::from_str("x"), &NSString::from_str(CHROMIUM_SOURCE_URL));
        assert_eq!(snapshot_of(&pb.0).source.and_then(|s| s.url), None, "only web pages are kept as a source");
    }
}
