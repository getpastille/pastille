// SPDX-License-Identifier: GPL-2.0-or-later
//! macOS pasteboard, front app and Accessibility, through AppKit.

use std::process::Command;
use std::sync::atomic::{AtomicIsize, Ordering};

use objc2::rc::Retained;
use objc2::runtime::ProtocolObject;
use objc2_app_kit::{
    NSPasteboard, NSPasteboardTypeFileURL, NSPasteboardTypeHTML, NSPasteboardTypeRTF, NSPasteboardTypeString,
    NSPasteboardWriting, NSWorkspace,
};
use objc2_foundation::{NSArray, NSData, NSString, NSURL};

use crate::clipboard::{PasteContent, Snapshot};
use crate::settings::SourceApp;

/// Change count of the pasteboard right after Pastille itself wrote to it.
static OWN_CHANGE: AtomicIsize = AtomicIsize::new(-1);

const ACCESSIBILITY_PANE: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility";
const SCREEN_RECORDING_PANE: &str = "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrusted() -> bool;
}

/// Whether macOS lets Pastille press keys in other apps. Asks nothing, shows nothing.
pub fn accessibility_trusted() -> bool {
    // SAFETY: AXIsProcessTrusted takes no argument and only reads the process's TCC state.
    unsafe { AXIsProcessTrusted() }
}

pub fn open_accessibility_settings() -> Result<(), String> {
    Command::new("open").arg(ACCESSIBILITY_PANE).status().map_err(|e| e.to_string()).map(|_| ())
}

/// Whether macOS lets Pastille read the screen. Asks nothing, shows nothing.
pub fn screen_recording_allowed() -> bool {
    objc2_core_graphics::CGPreflightScreenCaptureAccess()
}

/// Adds Pastille to the Screen Recording list (macOS asks once), then opens that pane.
pub fn open_screen_recording_settings() -> Result<(), String> {
    let _ = objc2_core_graphics::CGRequestScreenCaptureAccess();
    Command::new("open").arg(SCREEN_RECORDING_PANE).status().map_err(|e| e.to_string()).map(|_| ())
}

fn front_app() -> Option<SourceApp> {
    let app = NSWorkspace::sharedWorkspace().frontmostApplication()?;
    let bundle = app.bundleIdentifier()?.to_string();
    let name = app.localizedName().map(|n| n.to_string()).unwrap_or_else(|| bundle.clone());
    Some(SourceApp { name, bundle })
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
    Snapshot { own: change == OWN_CHANGE.load(Ordering::SeqCst), types, app: front_app(), html, rtf, files }
}

/// Remembers that the current pasteboard content is Pastille's own, so it is not recorded again.
pub fn mark_own() {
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
}
