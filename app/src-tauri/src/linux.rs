// SPDX-License-Identifier: MIT
//! Linux clipboard, front window, text recognition and paste key, through X11.
//!
//! GNOME on Wayland lets no app watch the clipboard or press keys in another one, so Pastille runs
//! on XWayland, where both work: the compositor keeps the X11 and Wayland clipboards in step.

use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::Mutex;

use arboard::{Clipboard, ImageData};
use x11rb::connection::Connection;
use x11rb::protocol::xproto::{AtomEnum, ConnectionExt, CreateWindowAux, EventMask, Window, WindowClass};
use x11rb::protocol::Event;
use x11rb::rust_connection::RustConnection;

use crate::clipboard::{sha256_hex, PasteContent, Snapshot, Source};
use crate::settings::SourceApp;

/// The key held with V to paste.
pub const PASTE_MODIFIER: enigo::Key = enigo::Key::Control;

/// What Pastille itself last put on the clipboard, by fingerprint: it is not recorded again.
static OWN: Mutex<Option<String>> = Mutex::new(None);

/// Pastille keeps the clipboard it wrote: on X11 the content lives in its owner's process.
static WRITER: Mutex<Option<Clipboard>> = Mutex::new(None);

/// Languages Tesseract reads, when their data is installed.
const OCR_LANGUAGES: [&str; 2] = ["fra", "eng"];

/// How long the owner of the clipboard has to list its formats.
const TARGETS_TIMEOUT_MS: u64 = 300;

/// Puts Pastille on XWayland before GTK or any thread starts. Called first thing in `run`.
pub fn prefer_x11() {
    if std::env::var_os("WAYLAND_DISPLAY").is_some() && std::env::var_os("DISPLAY").is_some() {
        // Rust 2021: setting the environment is safe; nothing else runs yet.
        std::env::set_var("GDK_BACKEND", "x11");
        std::env::set_var("XDG_SESSION_TYPE", "x11");
    }
}

/// Gives the palette the focus. GNOME refuses it to a window that asks without a recent time (focus
/// stealing prevention) and only flags it; a fresh X server time is as recent as any user action.
pub fn bring_to_front(window: &tauri::WebviewWindow) {
    use gtk::prelude::{Cast, GtkWindowExt, WidgetExt};
    let Ok(gtk_window) = window.gtk_window() else { return };
    let Some(x11) = gtk_window.window().and_then(|w| w.downcast::<gdkx11::X11Window>().ok()) else { return };
    gtk_window.present_with_time(gdkx11::functions::x11_get_server_time(&x11));
}

/// Whether the active window is one of Pastille's own (the palette, while its menu is open).
pub fn focus_is_ours() -> bool {
    X11::connect().and_then(|x| x.active_pid()).is_some_and(|pid| pid == std::process::id())
}

/// X11 lets any client send keys: nothing to allow.
pub fn accessibility_trusted() -> bool {
    true
}

pub fn open_accessibility_settings() -> Result<(), String> {
    Ok(())
}

/// Tesseract, when it is installed; else no engine and images are kept without their text.
pub fn ocr_engine() -> &'static str {
    if tesseract_languages().is_empty() { "none" } else { "tesseract" }
}

fn tesseract_languages() -> Vec<&'static str> {
    let Ok(out) = Command::new("tesseract").arg("--list-langs").stderr(Stdio::null()).output() else { return Vec::new() };
    let listed = String::from_utf8_lossy(&out.stdout).into_owned();
    OCR_LANGUAGES.into_iter().filter(|l| listed.lines().any(|line| line.trim() == *l)).collect()
}

/// The text of an image, read by Tesseract on this machine: one line per line of text.
pub fn recognize_text(png: &[u8]) -> String {
    let langs = tesseract_languages();
    if langs.is_empty() {
        return String::new();
    }
    let child = Command::new("tesseract")
        .args(["stdin", "stdout", "-l", &langs.join("+")])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn();
    let Ok(mut child) = child else { return String::new() };
    if let Some(mut stdin) = child.stdin.take() {
        if stdin.write_all(png).is_err() {
            return String::new();
        }
    }
    let Ok(out) = child.wait_with_output() else { return String::new() };
    clean_lines(&String::from_utf8_lossy(&out.stdout))
}

fn clean_lines(text: &str) -> String {
    text.lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")
}

/// The languages of the session, most preferred first (e.g. "fr_FR").
pub fn preferred_languages() -> Vec<String> {
    languages_from(|name| std::env::var(name).ok())
}

fn languages_from(var: impl Fn(&str) -> Option<String>) -> Vec<String> {
    if let Some(list) = var("LANGUAGE").filter(|l| !l.is_empty()) {
        return list.split(':').filter(|l| !l.is_empty()).map(str::to_owned).collect();
    }
    ["LC_ALL", "LC_MESSAGES", "LANG"]
        .iter()
        .find_map(|name| var(name).filter(|v| !v.is_empty() && v != "C" && v != "POSIX"))
        .into_iter()
        .collect()
}

/// What the clipboard holds besides plain text, and the X11 window in front, if any.
pub fn snapshot() -> Snapshot {
    let mut cb = match Clipboard::new() {
        Ok(cb) => cb,
        Err(e) => {
            eprintln!("pastille: clipboard: {e}");
            return Snapshot::default();
        }
    };
    let files = file_list(&mut cb);
    let html = cb.get().html().ok().filter(|h| !h.trim().is_empty());
    let x = X11::connect();
    // Written by Pastille, or copied while its own palette was in front.
    let own = OWN.lock().ok().and_then(|o| o.clone()).is_some_and(|f| Some(f) == fingerprint(&mut cb))
        || x.as_ref().and_then(X11::active_pid) == Some(std::process::id());
    let types = x.as_ref().map(X11::clipboard_targets).unwrap_or_default();
    let front = x.as_ref().and_then(X11::front_window);
    let source = Source { url: None, title: front.as_ref().and_then(|w| w.title.clone()) };
    Snapshot { own, types, app: front.map(|w| w.app), html, rtf: None, files, source: source.known() }
}

fn file_list(cb: &mut Clipboard) -> Vec<String> {
    cb.get().file_list().unwrap_or_default().into_iter().map(|p| p.to_string_lossy().into_owned()).collect()
}

/// Files, else text, else image bytes: what tells one clipboard content from another.
fn fingerprint(cb: &mut Clipboard) -> Option<String> {
    let files = file_list(cb);
    if !files.is_empty() {
        return Some(sha256_hex(files.join("\n").as_bytes()));
    }
    if let Ok(text) = cb.get_text() {
        return Some(sha256_hex(text.as_bytes()));
    }
    cb.get_image().ok().map(|img| sha256_hex(&img.bytes))
}

/// Writes text with its HTML form, or files, in one clipboard change.
pub fn write(content: &PasteContent) -> Result<(), String> {
    with_writer(|cb| match content.files.as_deref() {
        Some(files) if !files.is_empty() => {
            // Marked before writing, so the watcher never sees it as new.
            set_own(sha256_hex(files.join("\n").as_bytes()));
            cb.set().file_list(&files.iter().map(PathBuf::from).collect::<Vec<_>>())
        }
        _ => {
            set_own(sha256_hex(content.text.as_bytes()));
            match &content.html {
                Some(html) => cb.set().html(html.as_str(), Some(content.text.as_str())),
                None => cb.set_text(content.text.as_str()),
            }
        }
    })
}

pub fn write_image(image: ImageData) -> Result<(), String> {
    set_own(sha256_hex(&image.bytes));
    with_writer(|cb| cb.set_image(image))
}

/// Writes through the clipboard Pastille keeps for the life of the process.
fn with_writer(write: impl FnOnce(&mut Clipboard) -> Result<(), arboard::Error>) -> Result<(), String> {
    let mut writer = WRITER.lock().map_err(|e| e.to_string())?;
    if writer.is_none() {
        *writer = Some(Clipboard::new().map_err(|e| e.to_string())?);
    }
    write(writer.as_mut().ok_or("clipboard unavailable")?).map_err(|e| e.to_string())
}

fn set_own(print: String) {
    if let Ok(mut own) = OWN.lock() {
        *own = Some(print);
    }
}

/// The window in front: its app (WM_CLASS) and title.
struct FrontWindow {
    app: SourceApp,
    title: Option<String>,
}

/// A short-lived X11 connection for reading the clipboard's formats and the active window.
struct X11 {
    conn: RustConnection,
    root: Window,
}

impl X11 {
    fn connect() -> Option<Self> {
        let (conn, screen) = x11rb::connect(None).ok()?;
        let root = conn.setup().roots.get(screen)?.root;
        Some(Self { conn, root })
    }

    fn atom(&self, name: &str) -> Option<u32> {
        Some(self.conn.intern_atom(false, name.as_bytes()).ok()?.reply().ok()?.atom)
    }

    fn atom_name(&self, atom: u32) -> Option<String> {
        let reply = self.conn.get_atom_name(atom).ok()?.reply().ok()?;
        String::from_utf8(reply.name).ok()
    }

    fn property(&self, window: Window, name: &str, kind: impl Into<u32>) -> Option<Vec<u8>> {
        let atom = self.atom(name)?;
        let reply = self.conn.get_property(false, window, atom, kind, 0, 4096).ok()?.reply().ok()?;
        (reply.format != 0).then_some(reply.value)
    }

    fn text_property(&self, window: Window, name: &str, kind: impl Into<u32>) -> Option<String> {
        let bytes = self.property(window, name, kind)?;
        Some(String::from_utf8_lossy(&bytes).trim_end_matches('\0').trim().to_owned()).filter(|s| !s.is_empty())
    }

    /// The formats the clipboard's owner offers (`TARGETS`), e.g. "text/html" or a password hint.
    fn clipboard_targets(&self) -> Vec<String> {
        self.read_targets().unwrap_or_default()
    }

    fn read_targets(&self) -> Option<Vec<String>> {
        let (clipboard, targets, prop) = (self.atom("CLIPBOARD")?, self.atom("TARGETS")?, self.atom("PASTILLE_TARGETS")?);
        let window = self.conn.generate_id().ok()?;
        let aux = CreateWindowAux::new().event_mask(EventMask::PROPERTY_CHANGE);
        self.conn.create_window(0, window, self.root, 0, 0, 1, 1, 0, WindowClass::INPUT_ONLY, 0, &aux).ok()?;
        self.conn.convert_selection(window, clipboard, targets, prop, x11rb::CURRENT_TIME).ok()?;
        self.conn.flush().ok()?;
        let answered = self.wait_selection(window);
        let atoms = answered
            .then(|| self.conn.get_property(true, window, prop, AtomEnum::ATOM, 0, 1024).ok()?.reply().ok())
            .flatten()
            .and_then(|r| r.value32().map(|v| v.collect::<Vec<u32>>()))
            .unwrap_or_default();
        let _ = self.conn.destroy_window(window);
        let _ = self.conn.flush();
        Some(atoms.into_iter().filter_map(|a| self.atom_name(a)).collect())
    }

    fn wait_selection(&self, window: Window) -> bool {
        let deadline = std::time::Instant::now() + std::time::Duration::from_millis(TARGETS_TIMEOUT_MS);
        while std::time::Instant::now() < deadline {
            match self.conn.poll_for_event() {
                Ok(Some(Event::SelectionNotify(e))) if e.requestor == window => return e.property != 0,
                Ok(Some(_)) => {}
                Ok(None) => std::thread::sleep(std::time::Duration::from_millis(5)),
                Err(_) => return false,
            }
        }
        false
    }

    /// A 32-bit property, such as a window id or a process id.
    fn number(&self, window: Window, name: &str, kind: impl Into<u32>) -> Option<u32> {
        let bytes = self.property(window, name, kind)?;
        Some(u32::from_ne_bytes(bytes.get(..4)?.try_into().ok()?))
    }

    /// The active X11 window. None when a Wayland window is in front: XWayland cannot see it.
    fn active_window(&self) -> Option<Window> {
        self.number(self.root, "_NET_ACTIVE_WINDOW", AtomEnum::WINDOW).filter(|w| *w != 0)
    }

    fn active_pid(&self) -> Option<u32> {
        self.number(self.active_window()?, "_NET_WM_PID", AtomEnum::CARDINAL)
    }

    fn front_window(&self) -> Option<FrontWindow> {
        let window = self.active_window()?;
        let class = self.property(window, "WM_CLASS", AtomEnum::STRING)?;
        let (bundle, name) = wm_class(&class)?;
        let title = self.text_property(window, "_NET_WM_NAME", self.atom("UTF8_STRING")?)
            .or_else(|| self.text_property(window, "WM_NAME", AtomEnum::STRING));
        Some(FrontWindow { app: SourceApp { name, bundle }, title })
    }
}

/// WM_CLASS holds "instance\0Class\0": the class names the app, its lower case identifies it.
fn wm_class(raw: &[u8]) -> Option<(String, String)> {
    let parts: Vec<&str> = std::str::from_utf8(raw).ok()?.split('\0').filter(|s| !s.is_empty()).collect();
    let class = parts.get(1).or(parts.first())?.to_string();
    Some((class.to_lowercase(), class))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wm_class_names_the_app_by_its_class() {
        assert_eq!(wm_class(b"code\0Code\0"), Some(("code".into(), "Code".into())));
        assert_eq!(wm_class(b"xterm\0"), Some(("xterm".into(), "xterm".into())));
        assert_eq!(wm_class(b""), None);
    }

    #[test]
    fn languages_follow_language_then_locale() {
        let env = |pairs: &'static [(&'static str, &'static str)]| {
            move |name: &str| pairs.iter().find(|(k, _)| *k == name).map(|(_, v)| v.to_string())
        };
        assert_eq!(languages_from(env(&[("LANGUAGE", "fr_FR:en"), ("LANG", "de_DE.UTF-8")])), ["fr_FR", "en"]);
        assert_eq!(languages_from(env(&[("LC_ALL", "C"), ("LANG", "fr_FR.UTF-8")])), ["fr_FR.UTF-8"]);
        assert!(languages_from(env(&[])).is_empty());
    }

    #[test]
    fn recognised_text_keeps_one_line_per_line() {
        // Tesseract ends a page with a form feed.
        assert_eq!(clean_lines("  Hello \n\n world\n\u{c}"), "Hello\nworld");
    }
}
