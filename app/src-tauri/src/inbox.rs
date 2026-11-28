// SPDX-License-Identifier: MIT
//! The copies waiting for the interface. The history lives in the interface, which loads only at
//! the first opening after login: copies made before wait here, sealed like the history, with
//! the time they were made. The interface takes them all when it loads, and each new one as it
//! is told there is one.

use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use serde_json::Value;

use crate::seal::Sealer;

/// The newest copies kept while the interface sleeps; older ones would fall out of the history anyway.
const MAX_WAITING: usize = 500;

#[derive(Clone)]
pub struct Inbox {
    path: PathBuf,
    sealer: Sealer,
    lock: Arc<Mutex<()>>,
}

impl Inbox {
    pub fn new(path: PathBuf, sealer: Sealer) -> Self {
        Self { path, sealer, lock: Arc::new(Mutex::new(())) }
    }

    /// Adds one copy after those already waiting.
    pub fn push(&self, clip: Value) -> Result<(), String> {
        let _guard = self.lock.lock().map_err(|e| e.to_string())?;
        let mut waiting = self.read();
        waiting.push(clip);
        let skip = waiting.len().saturating_sub(MAX_WAITING);
        self.write(&waiting[skip..])
    }

    /// Every waiting copy, oldest first; the inbox is empty afterwards.
    pub fn take(&self) -> Vec<Value> {
        let Ok(_guard) = self.lock.lock() else { return Vec::new() };
        let waiting = self.read();
        if let Err(e) = fs::remove_file(&self.path) {
            if e.kind() != std::io::ErrorKind::NotFound {
                eprintln!("pastille: inbox not emptied: {e}");
            }
        }
        waiting
    }

    /// The images of the waiting copies, which the history does not hold yet and must not lose.
    pub fn image_paths(&self) -> Vec<String> {
        let Ok(_guard) = self.lock.lock() else { return Vec::new() };
        self.read().iter().filter_map(|c| c.get("imagePath")?.as_str().map(String::from)).collect()
    }

    fn read(&self) -> Vec<Value> {
        let Ok(bytes) = fs::read(&self.path) else { return Vec::new() };
        match self.sealer.open(&bytes).map_err(|e| e.to_string()).and_then(|b| serde_json::from_slice(&b).map_err(|e| e.to_string())) {
            Ok(waiting) => waiting,
            Err(e) => {
                eprintln!("pastille: inbox unreadable ({e}), dropped");
                Vec::new()
            }
        }
    }

    /// Atomic write: a temporary file, then a rename.
    fn write(&self, waiting: &[Value]) -> Result<(), String> {
        let json = serde_json::to_vec(waiting).map_err(|e| e.to_string())?;
        let tmp = self.path.with_extension("tmp");
        fs::write(&tmp, self.sealer.seal(&json)?).map_err(|e| e.to_string())?;
        fs::rename(&tmp, &self.path).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn inbox(name: &str, key: Option<[u8; 32]>) -> Inbox {
        let dir = std::env::temp_dir().join(format!("pastille-inbox-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Inbox::new(dir.join("inbox"), Sealer::new(key))
    }

    #[test]
    fn copies_come_out_in_order_once() {
        let inbox = inbox("order", None);
        inbox.push(json!({"text": "one"})).unwrap();
        inbox.push(json!({"text": "two"})).unwrap();
        assert_eq!(inbox.take(), vec![json!({"text": "one"}), json!({"text": "two"})]);
        assert!(inbox.take().is_empty());
    }

    #[test]
    fn waiting_copies_are_sealed_on_disk() {
        let inbox = inbox("sealed", Some([7; 32]));
        inbox.push(json!({"text": "my secret note"})).unwrap();
        let raw = fs::read(&inbox.path).unwrap();
        assert!(Sealer::is_sealed(&raw));
        assert!(!String::from_utf8_lossy(&raw).contains("secret"));
        assert_eq!(inbox.take(), vec![json!({"text": "my secret note"})]);
    }

    #[test]
    fn only_the_newest_copies_wait() {
        let inbox = inbox("cap", None);
        for i in 0..MAX_WAITING + 3 {
            inbox.push(json!({"n": i})).unwrap();
        }
        let waiting = inbox.take();
        assert_eq!(waiting.len(), MAX_WAITING);
        assert_eq!(waiting[0], json!({"n": 3}));
    }

    #[test]
    fn the_images_of_waiting_copies_are_listed() {
        let inbox = inbox("images", None);
        inbox.push(json!({"kind": "image", "imagePath": "/a.png"})).unwrap();
        inbox.push(json!({"kind": "text", "text": "x"})).unwrap();
        assert_eq!(inbox.image_paths(), vec!["/a.png".to_string()]);
    }
}
