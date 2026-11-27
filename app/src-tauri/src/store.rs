// SPDX-License-Identifier: GPL-2.0-or-later
//! Local storage: <app data>/state.json and images/. With a key, state.json is encrypted
//! (ChaCha20-Poly1305); a file written in clear by an older version is read, then rewritten encrypted.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use chacha20poly1305::aead::{Aead, AeadCore, KeyInit, OsRng};
use chacha20poly1305::{ChaCha20Poly1305, Key, Nonce};

/// First bytes of an encrypted state file, then a 12-byte nonce, then the ciphertext.
const MAGIC: &[u8] = b"PASTILLE1\n";
const NONCE_LEN: usize = 12;

pub struct Store {
    pub dir: PathBuf,
    pub images_dir: PathBuf,
    key: Option<Key>,
}

impl Store {
    pub fn open(dir: PathBuf, key: Option<[u8; 32]>) -> Result<Self, String> {
        let images_dir = dir.join("images");
        fs::create_dir_all(&images_dir).map_err(|e| e.to_string())?;
        Ok(Self { dir, images_dir, key: key.map(Key::from) })
    }

    fn state_path(&self) -> PathBuf {
        self.dir.join("state.json")
    }

    /// The state as JSON; empty when nothing was saved yet. A file this key cannot open is set
    /// aside (state.json.unreadable) rather than overwritten.
    pub fn load(&self) -> String {
        let Ok(bytes) = fs::read(self.state_path()) else { return String::new() };
        match self.decode(&bytes) {
            Ok(json) => json,
            Err(e) => {
                eprintln!("pastille: history unreadable ({e}), kept aside as state.json.unreadable");
                let _ = fs::rename(self.state_path(), self.dir.join("state.json.unreadable"));
                String::new()
            }
        }
    }

    fn decode(&self, bytes: &[u8]) -> Result<String, String> {
        let Some(sealed) = bytes.strip_prefix(MAGIC) else {
            return String::from_utf8(bytes.to_vec()).map_err(|e| e.to_string());
        };
        let key = self.key.as_ref().ok_or("encrypted history but no key")?;
        if sealed.len() < NONCE_LEN {
            return Err("truncated history".into());
        }
        let (nonce, ciphertext) = sealed.split_at(NONCE_LEN);
        let plain = ChaCha20Poly1305::new(key)
            .decrypt(Nonce::from_slice(nonce), ciphertext)
            .map_err(|_| "wrong key or damaged history".to_string())?;
        String::from_utf8(plain).map_err(|e| e.to_string())
    }

    fn encode(&self, json: &str) -> Result<Vec<u8>, String> {
        let Some(key) = &self.key else { return Ok(json.as_bytes().to_vec()) };
        let nonce = ChaCha20Poly1305::generate_nonce(&mut OsRng);
        let ciphertext = ChaCha20Poly1305::new(key).encrypt(&nonce, json.as_bytes()).map_err(|e| e.to_string())?;
        Ok([MAGIC, nonce.as_slice(), &ciphertext].concat())
    }

    /// Atomic write: a temporary file, then a rename.
    pub fn save(&self, json: &str) -> Result<(), String> {
        serde_json::from_str::<serde_json::Value>(json).map_err(|e| format!("invalid state: {e}"))?;
        let tmp = self.dir.join("state.json.tmp");
        fs::write(&tmp, self.encode(json)?).map_err(|e| e.to_string())?;
        fs::rename(&tmp, self.state_path()).map_err(|e| e.to_string())
    }

    /// Deletes the images the state no longer refers to.
    pub fn gc_images(&self, keep: &[String]) -> Result<usize, String> {
        let keep: HashSet<&Path> = keep.iter().map(Path::new).collect();
        let mut removed = 0;
        for entry in fs::read_dir(&self.images_dir).map_err(|e| e.to_string())? {
            let path = entry.map_err(|e| e.to_string())?.path();
            if !keep.contains(path.as_path()) && fs::remove_file(&path).is_ok() {
                removed += 1;
            }
        }
        Ok(removed)
    }

    /// Accepts only images stored in the app's own folder.
    pub fn owns_image(&self, path: &str) -> bool {
        Path::new(path).parent() == Some(self.images_dir.as_path())
    }
}

/// The history key, kept in the macOS keychain and created on first use.
#[cfg(target_os = "macos")]
pub fn history_key() -> Option<[u8; 32]> {
    const SERVICE: &str = "io.github.perloudo.pastille";
    const ACCOUNT: &str = "history-key";
    let entry = keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| eprintln!("pastille: keychain: {e}")).ok()?;
    let parse = |hex_key: &str| hex::decode(hex_key).ok().and_then(|b| <[u8; 32]>::try_from(b).ok());
    match entry.get_password() {
        Ok(stored) => parse(&stored),
        Err(keyring::Error::NoEntry) => {
            let key: [u8; 32] = ChaCha20Poly1305::generate_key(&mut OsRng).into();
            match entry.set_password(&hex::encode(key)) {
                Ok(()) => Some(key),
                Err(e) => {
                    eprintln!("pastille: keychain: {e}; the history stays unencrypted");
                    None
                }
            }
        }
        Err(e) => {
            eprintln!("pastille: keychain: {e}; the history stays unencrypted");
            None
        }
    }
}

#[cfg(not(target_os = "macos"))]
pub fn history_key() -> Option<[u8; 32]> {
    None
}

const TESSERACT: &str = "tesseract";

/// The text of an image, line by line: Apple Vision on macOS, tesseract elsewhere or when Vision
/// finds nothing; an empty string when no engine reads it.
pub fn ocr(path: &str, langs: &str) -> String {
    ocr_with(path, langs, TESSERACT)
}

fn ocr_with(path: &str, langs: &str, tesseract: &str) -> String {
    #[cfg(target_os = "macos")]
    match crate::vision::recognize(path) {
        Ok(text) if !text.trim().is_empty() => return text,
        Ok(_) => {}
        Err(e) => eprintln!("pastille: Vision could not read {path}: {e}"),
    }
    Command::new(tesseract)
        .args([path, "stdout", "-l", langs, "--psm", "3"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| tidy_lines(&String::from_utf8_lossy(&o.stdout)))
        .unwrap_or_default()
}

/// Each line trimmed, blank lines dropped.
fn tidy_lines(text: &str) -> String {
    text.lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store(name: &str, key: Option<[u8; 32]>) -> Store {
        let dir = std::env::temp_dir().join(format!("pastille-store-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        Store::open(dir, key).unwrap()
    }

    #[test]
    fn save_then_load_and_reject_invalid_json() {
        let s = temp_store("save", None);
        assert_eq!(s.load(), "");
        s.save(r#"{"items":[]}"#).unwrap();
        assert_eq!(s.load(), r#"{"items":[]}"#);
        assert!(s.save("not json").is_err());
        assert_eq!(s.load(), r#"{"items":[]}"#, "an invalid state overwrites nothing");
        fs::remove_dir_all(&s.dir).unwrap();
    }

    #[test]
    fn with_a_key_the_file_is_not_readable_in_clear() {
        let s = temp_store("sealed", Some([7; 32]));
        s.save(r#"{"items":[{"text":"secret note"}]}"#).unwrap();
        let raw = fs::read(s.dir.join("state.json")).unwrap();
        assert!(raw.starts_with(MAGIC));
        assert!(!String::from_utf8_lossy(&raw).contains("secret note"));
        assert_eq!(s.load(), r#"{"items":[{"text":"secret note"}]}"#);
        fs::remove_dir_all(&s.dir).unwrap();
    }

    #[test]
    fn a_clear_file_from_an_older_version_is_read_then_sealed() {
        let s = temp_store("migrate", Some([9; 32]));
        fs::write(s.dir.join("state.json"), r#"{"items":[]}"#).unwrap();
        assert_eq!(s.load(), r#"{"items":[]}"#);
        s.save(&s.load()).unwrap();
        assert!(fs::read(s.dir.join("state.json")).unwrap().starts_with(MAGIC));
        fs::remove_dir_all(&s.dir).unwrap();
    }

    #[test]
    fn a_wrong_key_sets_the_file_aside_instead_of_losing_it() {
        let dir = std::env::temp_dir().join(format!("pastille-store-wrongkey-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        Store::open(dir.clone(), Some([1; 32])).unwrap().save(r#"{"items":[]}"#).unwrap();
        let other = Store::open(dir.clone(), Some([2; 32])).unwrap();
        assert_eq!(other.load(), "");
        assert!(dir.join("state.json.unreadable").exists());
        fs::remove_dir_all(&dir).unwrap();
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn on_mac_the_text_of_an_image_is_read_by_vision_and_keeps_its_lines() {
        let shot = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docs/screenshot-search.png");
        let text = ocr_with(shot, "fra+eng", "/nonexistent/tesseract");
        assert!(text.contains("Historique"), "{text}");
        assert!(text.lines().count() > 5, "{text}");
    }

    #[test]
    fn without_any_engine_the_text_is_empty() {
        assert_eq!(ocr_with("/nonexistent/image.png", "eng", "/nonexistent/tesseract"), "");
    }

    #[test]
    fn gc_keeps_referenced_images_only() {
        let s = temp_store("gc", None);
        let a = s.images_dir.join("a.png");
        let b = s.images_dir.join("b.png");
        fs::write(&a, b"a").unwrap();
        fs::write(&b, b"b").unwrap();
        let removed = s.gc_images(&[a.to_string_lossy().into_owned()]).unwrap();
        assert_eq!(removed, 1);
        assert!(a.exists() && !b.exists());
        assert!(s.owns_image(&a.to_string_lossy()));
        assert!(!s.owns_image("/etc/passwd"));
        fs::remove_dir_all(&s.dir).unwrap();
    }
}
