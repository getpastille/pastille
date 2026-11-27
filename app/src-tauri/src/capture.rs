// SPDX-License-Identifier: GPL-2.0-or-later
//! Screen capture: the area the person selects becomes one copy, its text when it has some, its
//! image otherwise. The copy goes straight into the history: the clipboard watcher ignores what
//! Pastille writes itself, so it would never see it.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::clipboard::{self, sha256_hex, Clip, PasteContent};
use crate::settings::SourceApp;
use crate::{store, toast, window};

/// The source shown for captures, so that they read as such and fold into bursts together.
pub const CAPTURE_BUNDLE: &str = "io.github.perloudo.clipdeck.capture";
const CAPTURE_NAME: &str = "Capture";
const SCREENCAPTURE: &str = "/usr/sbin/screencapture";
const OCR_LANGS: &str = "fra+eng";

/// One capture at a time: a second press while the selection is open does nothing.
static CAPTURING: AtomicBool = AtomicBool::new(false);

/// What a capture produced, for the confirmation bubble.
#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct Outcome {
    /// "text" or "image".
    pub kind: &'static str,
    pub lines: usize,
}

fn capture_app() -> SourceApp {
    SourceApp { name: CAPTURE_NAME.into(), bundle: CAPTURE_BUNDLE.into() }
}

/// The copy made from a capture: its text with the image kept beside it, or the image alone when
/// no text was found.
pub fn clip_for(text: &str, image_path: &str, image_hash: &str) -> (Clip, Outcome) {
    let text = text.trim();
    let mut clip = match clipboard::text_clip(text) {
        Some(clip) => clip,
        None => Clip::new("image", String::new(), image_hash.to_owned()),
    };
    clip.image_path = Some(image_path.to_owned());
    clip.app = Some(capture_app());
    clip.capture = true;
    let outcome = if clip.kind == "text" {
        Outcome { kind: "text", lines: text.lines().filter(|l| !l.trim().is_empty()).count() }
    } else {
        Outcome { kind: "image", lines: 0 }
    };
    (clip, outcome)
}

/// Where the selection is written while the person draws it: outside the images folder, which
/// the cleanup that follows each save empties of what the history does not refer to.
fn selection_file() -> PathBuf {
    std::env::temp_dir().join(format!("pastille-capture-{}.png", std::process::id()))
}

/// Moves the captured file next to the other images, named after its content.
fn keep_image(tmp: &Path, images_dir: &Path) -> Result<(PathBuf, String), String> {
    let bytes = fs::read(tmp).map_err(|e| e.to_string())?;
    let hash = sha256_hex(&bytes);
    let kept = images_dir.join(format!("{hash}.png"));
    // A rename fails across volumes: write the bytes already read instead.
    if fs::rename(tmp, &kept).is_err() {
        fs::write(&kept, &bytes).map_err(|e| e.to_string())?;
        let _ = fs::remove_file(tmp);
    }
    Ok((kept, hash))
}

/// Lets the person select an area; `None` when the selection was cancelled.
fn select_area() -> Result<Option<PathBuf>, String> {
    let tmp = selection_file();
    let _ = fs::remove_file(&tmp);
    // -i: interactive selection, -x: no sound, -o: no window shadow.
    Command::new(SCREENCAPTURE).arg("-i").arg("-x").arg("-o").arg(&tmp).status().map_err(|e| e.to_string())?;
    Ok(tmp.exists().then_some(tmp))
}

/// Without the Screen Recording permission, the palette explains it instead of capturing.
fn allowed(app: &AppHandle) -> bool {
    if crate::screen_recording_allowed() {
        return true;
    }
    window::show(app);
    let _ = app.emit("needs-screen-recording", ());
    false
}

fn run(app: &AppHandle, images_dir: &Path) -> Result<Option<Outcome>, String> {
    if !allowed(app) {
        return Ok(None);
    }
    let Some(tmp) = select_area()? else { return Ok(None) };
    let (image, hash) = keep_image(&tmp, images_dir)?;
    let image = image.to_string_lossy().into_owned();
    let text = store::ocr(&image, OCR_LANGS);
    let (clip, outcome) = clip_for(&text, &image, &hash);
    let content = if clip.kind == "text" {
        PasteContent { text: clip.text.clone(), ..PasteContent::default() }
    } else {
        PasteContent { image_path: Some(image), ..PasteContent::default() }
    };
    clipboard::write(&content)?;
    app.emit("clip", &clip).map_err(|e| e.to_string())?;
    Ok(Some(outcome))
}

/// Captures the text of an area, off the main thread: the selection waits for the person.
pub fn capture_text(app: &AppHandle, images_dir: PathBuf) {
    if CAPTURING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        match run(&app, &images_dir) {
            Ok(Some(outcome)) => toast::show(&app, &outcome),
            Ok(None) => {}
            Err(e) => eprintln!("pastille: capture failed: {e}"),
        }
        CAPTURING.store(false, Ordering::SeqCst);
    });
}

/// The macOS capture of an area to the clipboard (⌃⇧⌘4): the watcher records it like any copy.
pub fn capture_image(app: &AppHandle) {
    if !allowed(app) {
        return;
    }
    thread::spawn(|| {
        if let Err(e) = Command::new(SCREENCAPTURE).args(["-i", "-c", "-x"]).status() {
            eprintln!("pastille: image capture failed: {e}");
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_found_becomes_a_text_copy_that_keeps_its_image() {
        let (clip, outcome) = clip_for("  Le montant total\ns'élève à 42 €.\n", "/data/images/h.png", "h");
        assert_eq!(clip.kind, "text");
        assert_eq!(clip.text, "Le montant total\ns'élève à 42 €.");
        assert_eq!(clip.hash, sha256_hex(clip.text.as_bytes()));
        assert_eq!(clip.image_path.as_deref(), Some("/data/images/h.png"));
        assert!(clip.capture);
        assert_eq!(clip.app.as_ref().map(|a| a.bundle.as_str()), Some(CAPTURE_BUNDLE));
        assert_eq!(outcome, Outcome { kind: "text", lines: 2 });
    }

    #[test]
    fn no_text_found_becomes_the_image() {
        let (clip, outcome) = clip_for(" \n ", "/data/images/h.png", "h");
        assert_eq!(clip.kind, "image");
        assert_eq!(clip.hash, "h");
        assert_eq!(clip.image_path.as_deref(), Some("/data/images/h.png"));
        assert_eq!(outcome, Outcome { kind: "image", lines: 0 });
    }

    #[test]
    fn the_selection_is_written_outside_the_images_the_cleanup_deletes() {
        let images = Path::new("/data/images");
        let tmp = selection_file();
        assert!(!tmp.starts_with(images));
        assert!(tmp.starts_with(std::env::temp_dir()));
    }

    #[test]
    fn the_capture_is_kept_under_its_content_hash() {
        let dir = std::env::temp_dir().join(format!("pastille-capture-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let tmp = dir.join("capture-1.png");
        fs::write(&tmp, b"png bytes").unwrap();
        let (kept, hash) = keep_image(&tmp, &dir).unwrap();
        assert_eq!(hash, sha256_hex(b"png bytes"));
        assert_eq!(kept, dir.join(format!("{hash}.png")));
        assert!(kept.exists() && !tmp.exists());
        fs::remove_dir_all(dir).unwrap();
    }
}
