// SPDX-License-Identifier: GPL-2.0-or-later
//! Persistance locale : <données de l'app>/state.json et images/. Rien ne sort de la machine.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

pub struct Store {
    pub dir: PathBuf,
    pub images_dir: PathBuf,
}

impl Store {
    pub fn open(dir: PathBuf) -> Result<Self, String> {
        let images_dir = dir.join("images");
        fs::create_dir_all(&images_dir).map_err(|e| e.to_string())?;
        Ok(Self { dir, images_dir })
    }

    fn state_path(&self) -> PathBuf {
        self.dir.join("state.json")
    }

    /// État brut (JSON) ; chaîne vide si rien n'est encore enregistré.
    pub fn load(&self) -> String {
        fs::read_to_string(self.state_path()).unwrap_or_default()
    }

    /// Écriture atomique : fichier temporaire puis renommage.
    pub fn save(&self, json: &str) -> Result<(), String> {
        serde_json::from_str::<serde_json::Value>(json).map_err(|e| format!("invalid state: {e}"))?;
        let tmp = self.dir.join("state.json.tmp");
        fs::write(&tmp, json).map_err(|e| e.to_string())?;
        fs::rename(&tmp, self.state_path()).map_err(|e| e.to_string())
    }

    /// Supprime les images que l'état ne référence plus.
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

    /// N'accepte que les images rangées dans le dossier de l'app.
    pub fn owns_image(&self, path: &str) -> bool {
        Path::new(path).parent() == Some(self.images_dir.as_path())
    }
}

/// OCR local via tesseract s'il est installé (brew/apt) ; chaîne vide sinon.
pub fn ocr(path: &str, langs: &str) -> String {
    Command::new("tesseract")
        .args([path, "stdout", "-l", langs, "--psm", "3"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).split_whitespace().collect::<Vec<_>>().join(" "))
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_store(name: &str) -> Store {
        let dir = std::env::temp_dir().join(format!("clipdeck-store-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        Store::open(dir).unwrap()
    }

    #[test]
    fn save_then_load_and_reject_invalid_json() {
        let s = temp_store("save");
        assert_eq!(s.load(), "");
        s.save(r#"{"items":[]}"#).unwrap();
        assert_eq!(s.load(), r#"{"items":[]}"#);
        assert!(s.save("pas du json").is_err());
        assert_eq!(s.load(), r#"{"items":[]}"#, "un état invalide n'écrase rien");
        fs::remove_dir_all(&s.dir).unwrap();
    }

    #[test]
    fn gc_keeps_referenced_images_only() {
        let s = temp_store("gc");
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
