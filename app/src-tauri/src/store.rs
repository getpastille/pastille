// SPDX-License-Identifier: MIT
//! Local storage: <app data>/state.json and images/. With a key, both are sealed
//! (ChaCha20-Poly1305); files written in clear by an older version are read, then sealed.

use std::collections::HashSet;
use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[cfg(test)]
use crate::seal::MAGIC;
use crate::inbox::Inbox;
use crate::seal::Sealer;

pub struct Store {
    pub dir: PathBuf,
    pub images: Images,
    pub inbox: Inbox,
    sealer: Sealer,
}

/// The images folder: PNG files, sealed when there is a key. Shared with the clipboard watcher.
#[derive(Clone)]
pub struct Images {
    pub dir: PathBuf,
    sealer: Sealer,
}

impl Images {
    /// Accepts only images stored in this folder.
    pub fn owns(&self, path: &str) -> bool {
        Path::new(path).parent() == Some(self.dir.as_path())
    }

    /// Writes an image under its hash, sealed; an image already there is kept.
    pub fn save_png(&self, hash: &str, rgba: image::RgbaImage) -> Result<PathBuf, String> {
        let path = self.dir.join(format!("{hash}.png"));
        if path.exists() {
            return Ok(path);
        }
        let mut png = Vec::new();
        rgba.write_to(&mut Cursor::new(&mut png), image::ImageFormat::Png).map_err(|e| e.to_string())?;
        let tmp = self.dir.join(format!("{hash}.png.tmp"));
        fs::write(&tmp, self.sealer.seal(&png)?).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
        Ok(path)
    }

    /// The PNG bytes of one of this folder's images.
    pub fn read_png(&self, path: &str) -> Result<Vec<u8>, String> {
        if !self.owns(path) {
            return Err("image path refused".into());
        }
        self.sealer.open(&fs::read(path).map_err(|e| e.to_string())?)
    }

    /// Seals the images an older version left in clear. Returns how many were sealed.
    pub fn seal_existing(&self) -> usize {
        if !self.sealer.has_key() {
            return 0;
        }
        let Ok(entries) = fs::read_dir(&self.dir) else { return 0 };
        entries
            .filter_map(Result::ok)
            .map(|e| e.path())
            .filter(|p| p.extension().is_some_and(|x| x == "png"))
            .filter(|p| self.seal_in_place(p).unwrap_or_else(|e| {
                eprintln!("pastille: image {} left as it was: {e}", p.display());
                false
            }))
            .count()
    }

    fn seal_in_place(&self, path: &Path) -> Result<bool, String> {
        let bytes = fs::read(path).map_err(|e| e.to_string())?;
        if Sealer::is_sealed(&bytes) {
            return Ok(false);
        }
        let tmp = path.with_extension("png.tmp");
        fs::write(&tmp, self.sealer.seal(&bytes)?).map_err(|e| e.to_string())?;
        fs::rename(&tmp, path).map_err(|e| e.to_string())?;
        Ok(true)
    }
}

impl Store {
    pub fn open(dir: PathBuf, key: Option<[u8; 32]>) -> Result<Self, String> {
        let images_dir = dir.join("images");
        fs::create_dir_all(&images_dir).map_err(|e| e.to_string())?;
        let sealer = Sealer::new(key);
        let images = Images { dir: images_dir, sealer: sealer.clone() };
        let sealed = images.seal_existing();
        if sealed > 0 {
            eprintln!("pastille: {sealed} images from an older version sealed");
        }
        let inbox = Inbox::new(dir.join("inbox"), sealer.clone());
        Ok(Self { dir, images, inbox, sealer })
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
        String::from_utf8(self.sealer.open(bytes)?).map_err(|e| e.to_string())
    }

    fn encode(&self, json: &str) -> Result<Vec<u8>, String> {
        self.sealer.seal(json.as_bytes())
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
        for entry in fs::read_dir(&self.images.dir).map_err(|e| e.to_string())? {
            let path = entry.map_err(|e| e.to_string())?.path();
            if !keep.contains(path.as_path()) && fs::remove_file(&path).is_ok() {
                removed += 1;
            }
        }
        Ok(removed)
    }

    /// Accepts only images stored in the app's own folder.
    pub fn owns_image(&self, path: &str) -> bool {
        self.images.owns(path)
    }
}

/// The history key, kept in the system's keychain (macOS Keychain, Secret Service on Linux) and
/// created on first use. Without a keychain the history stays unencrypted, as the log says.
pub fn history_key() -> Option<[u8; 32]> {
    const SERVICE: &str = "io.github.perloudo.pastille";
    const ACCOUNT: &str = "history-key";
    let entry = keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| eprintln!("pastille: keychain: {e}")).ok()?;
    let parse = |hex_key: &str| hex::decode(hex_key).ok().and_then(|b| <[u8; 32]>::try_from(b).ok());
    match entry.get_password() {
        Ok(stored) => parse(&stored),
        Err(keyring::Error::NoEntry) => {
            let key: [u8; 32] = rand_key();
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

fn rand_key() -> [u8; 32] {
    use chacha20poly1305::aead::{KeyInit, OsRng};
    chacha20poly1305::ChaCha20Poly1305::generate_key(&mut OsRng).into()
}

/// Which engine reads the text of images: Apple Vision on macOS, built in; tesseract elsewhere,
/// when installed; none otherwise.
pub fn ocr_engine() -> &'static str {
    if cfg!(target_os = "macos") {
        "vision"
    } else if Command::new("tesseract").arg("--version").stdout(Stdio::null()).stderr(Stdio::null()).status().is_ok() {
        "tesseract"
    } else {
        "none"
    }
}

/// The text of an image, one line per line of text; an empty string when there is none.
#[cfg(target_os = "macos")]
pub fn ocr(png: &[u8], _langs: &str) -> String {
    crate::macos::recognize_text(png)
}

/// Local OCR through tesseract when installed (brew/apt); an empty string otherwise. The image
/// goes in through stdin, so a sealed image is never written in clear for it.
#[cfg(not(target_os = "macos"))]
pub fn ocr(png: &[u8], langs: &str) -> String {
    use std::io::Write;
    let child = Command::new("tesseract")
        .args(["stdin", "stdout", "-l", langs, "--psm", "3"])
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
    child
        .wait_with_output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| tidy_lines(&String::from_utf8_lossy(&o.stdout)))
        .unwrap_or_default()
}

/// One line per line of text, without blank lines or runs of spaces.
#[cfg_attr(target_os = "macos", allow(dead_code))]
fn tidy_lines(raw: &str) -> String {
    raw.lines()
        .map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ocr_text_keeps_one_line_per_line_without_blanks() {
        assert_eq!(tidy_lines("  Facture   n° 12 \n\n Réglée\tle 28 \n"), "Facture n° 12\nRéglée le 28");
        assert_eq!(tidy_lines(" \n "), "");
    }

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

    #[test]
    fn images_are_sealed_on_disk_and_read_back() {
        let s = temp_store("images", Some([5; 32]));
        let path = s.images.save_png("abc", image::RgbaImage::from_raw(2, 1, vec![255, 0, 0, 255, 0, 255, 0, 255]).unwrap()).unwrap();
        let raw = fs::read(&path).unwrap();
        assert!(raw.starts_with(MAGIC), "no image sits in clear on the disk");
        let png = s.images.read_png(&path.to_string_lossy()).unwrap();
        assert_eq!(image::load_from_memory(&png).unwrap().into_rgba8().dimensions(), (2, 1));
        assert!(s.images.read_png("/etc/hosts").is_err());
        fs::remove_dir_all(&s.dir).unwrap();
    }

    #[test]
    fn clear_images_from_an_older_version_are_sealed_at_start() {
        let dir = std::env::temp_dir().join(format!("pastille-store-oldimg-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("images")).unwrap();
        fs::write(dir.join("images/old.png"), b"\x89PNG clear").unwrap();
        let s = Store::open(dir.clone(), Some([6; 32])).unwrap();
        assert!(fs::read(dir.join("images/old.png")).unwrap().starts_with(MAGIC));
        assert_eq!(s.images.read_png(&dir.join("images/old.png").to_string_lossy()).unwrap(), b"\x89PNG clear");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn gc_keeps_referenced_images_only() {
        let s = temp_store("gc", None);
        let a = s.images.dir.join("a.png");
        let b = s.images.dir.join("b.png");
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
