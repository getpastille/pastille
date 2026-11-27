// SPDX-License-Identifier: GPL-2.0-or-later
//! Surveillance et écriture du presse-papier (texte et images), sur la machine.

use std::path::{Path, PathBuf};
use std::thread;

use arboard::{Clipboard, ImageData};
use clipboard_master::{CallbackResult, ClipboardHandler, Master};
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

const MAX_TEXT: usize = 200_000;

/// Élément lu, envoyé à l'interface qui le classe et l'ajoute à l'historique.
#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Clip {
    pub kind: &'static str,
    pub text: String,
    pub hash: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_path: Option<String>,
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

/// Un texte vide, blanc ou trop long n'est pas gardé.
pub fn text_clip(text: &str) -> Option<Clip> {
    if text.trim().is_empty() || text.len() > MAX_TEXT {
        return None;
    }
    Some(Clip { kind: "text", text: text.to_owned(), hash: sha256_hex(text.as_bytes()), image_path: None })
}

fn save_png(dir: &Path, hash: &str, img: &ImageData) -> Result<PathBuf, String> {
    let path = dir.join(format!("{hash}.png"));
    if !path.exists() {
        let buf = image::RgbaImage::from_raw(img.width as u32, img.height as u32, img.bytes.to_vec())
            .ok_or("image du presse-papier invalide")?;
        buf.save(&path).map_err(|e| e.to_string())?;
    }
    Ok(path)
}

fn read_clip(cb: &mut Clipboard, images_dir: &Path) -> Option<Clip> {
    if let Ok(text) = cb.get_text() {
        if let Some(clip) = text_clip(&text) {
            return Some(clip);
        }
    }
    let img = cb.get_image().ok()?;
    let hash = sha256_hex(&img.bytes);
    match save_png(images_dir, &hash, &img) {
        Ok(path) => Some(Clip {
            kind: "image",
            text: String::new(),
            hash,
            image_path: Some(path.to_string_lossy().into_owned()),
        }),
        Err(e) => {
            eprintln!("clipdeck: image skipped: {e}");
            None
        }
    }
}

struct Watcher {
    app: AppHandle,
    clipboard: Clipboard,
    images_dir: PathBuf,
    last_hash: String,
}

impl ClipboardHandler for Watcher {
    fn on_clipboard_change(&mut self) -> CallbackResult {
        if let Some(clip) = read_clip(&mut self.clipboard, &self.images_dir) {
            if clip.hash != self.last_hash {
                self.last_hash = clip.hash.clone();
                let _ = self.app.emit("clip", &clip);
            }
        }
        CallbackResult::Next
    }

    fn on_clipboard_error(&mut self, error: std::io::Error) -> CallbackResult {
        eprintln!("clipdeck: surveillance du presse-papier: {error}");
        CallbackResult::Next
    }
}

/// Lance la surveillance dans un fil dédié (macOS : NSPasteboard.changeCount).
pub fn spawn_watcher(app: AppHandle, images_dir: PathBuf) {
    thread::spawn(move || {
        let clipboard = match Clipboard::new() {
            Ok(c) => c,
            Err(e) => return eprintln!("clipdeck: presse-papier inaccessible: {e}"),
        };
        let handler = Watcher { app, clipboard, images_dir, last_hash: String::new() };
        match Master::new(handler) {
            Ok(mut master) => {
                if let Err(e) = master.run() {
                    eprintln!("clipdeck: arrêt de la surveillance: {e}");
                }
            }
            Err(e) => eprintln!("clipdeck: surveillance impossible: {e}"),
        }
    });
}

/// Remplit le presse-papier avec un texte ou une image PNG enregistrée.
pub fn write(text: Option<String>, image_path: Option<String>) -> Result<(), String> {
    let mut cb = Clipboard::new().map_err(|e| e.to_string())?;
    if let Some(path) = image_path {
        let img = image::open(&path).map_err(|e| e.to_string())?.into_rgba8();
        let (w, h) = img.dimensions();
        let data = ImageData { width: w as usize, height: h as usize, bytes: img.into_raw().into() };
        return cb.set_image(data).map_err(|e| e.to_string());
    }
    cb.set_text(text.unwrap_or_default()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_clip_skips_blank_and_huge() {
        assert!(text_clip("   \n").is_none());
        assert!(text_clip(&"x".repeat(MAX_TEXT + 1)).is_none());
        let c = text_clip("bonjour").unwrap();
        assert_eq!(c.kind, "text");
        assert_eq!(c.hash, sha256_hex(b"bonjour"));
    }

    #[test]
    fn save_png_roundtrip() {
        let dir = std::env::temp_dir().join(format!("clipdeck-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let img = ImageData { width: 2, height: 1, bytes: vec![255, 0, 0, 255, 0, 255, 0, 255].into() };
        let path = save_png(&dir, "abc", &img).unwrap();
        let back = image::open(&path).unwrap().into_rgba8();
        assert_eq!(back.dimensions(), (2, 1));
        std::fs::remove_dir_all(dir).unwrap();
    }
}
