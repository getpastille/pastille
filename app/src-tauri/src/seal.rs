// SPDX-License-Identifier: MIT
//! One sealed format for everything Pastille writes about copies: the history and the images.
//! ChaCha20-Poly1305 with the history key; without a key the bytes stay as they are.

use chacha20poly1305::aead::{Aead, AeadCore, KeyInit, OsRng};
use chacha20poly1305::{ChaCha20Poly1305, Key, Nonce};

/// First bytes of a sealed file, then a 12-byte nonce, then the ciphertext.
pub const MAGIC: &[u8] = b"PASTILLE1\n";
const NONCE_LEN: usize = 12;

#[derive(Clone)]
pub struct Sealer {
    key: Option<Key>,
}

impl Sealer {
    pub fn new(key: Option<[u8; 32]>) -> Self {
        Self { key: key.map(Key::from) }
    }

    pub fn has_key(&self) -> bool {
        self.key.is_some()
    }

    pub fn is_sealed(bytes: &[u8]) -> bool {
        bytes.starts_with(MAGIC)
    }

    pub fn seal(&self, plain: &[u8]) -> Result<Vec<u8>, String> {
        let Some(key) = &self.key else { return Ok(plain.to_vec()) };
        let nonce = ChaCha20Poly1305::generate_nonce(&mut OsRng);
        let ciphertext = ChaCha20Poly1305::new(key).encrypt(&nonce, plain).map_err(|e| e.to_string())?;
        Ok([MAGIC, nonce.as_slice(), &ciphertext].concat())
    }

    /// The plain bytes; bytes that were never sealed (an older version) come back as they are.
    pub fn open(&self, bytes: &[u8]) -> Result<Vec<u8>, String> {
        let Some(sealed) = bytes.strip_prefix(MAGIC) else { return Ok(bytes.to_vec()) };
        let key = self.key.as_ref().ok_or("sealed data but no key")?;
        if sealed.len() < NONCE_LEN {
            return Err("truncated data".into());
        }
        let (nonce, ciphertext) = sealed.split_at(NONCE_LEN);
        ChaCha20Poly1305::new(key)
            .decrypt(Nonce::from_slice(nonce), ciphertext)
            .map_err(|_| "wrong key or damaged data".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sealed_bytes_open_with_the_key_only() {
        let s = Sealer::new(Some([3; 32]));
        let sealed = s.seal(b"png bytes").unwrap();
        assert!(Sealer::is_sealed(&sealed));
        assert!(!sealed.windows(9).any(|w| w == b"png bytes"));
        assert_eq!(s.open(&sealed).unwrap(), b"png bytes");
        assert!(Sealer::new(Some([4; 32])).open(&sealed).is_err());
        assert!(Sealer::new(None).open(&sealed).is_err());
        assert_eq!(s.open(b"old clear file").unwrap(), b"old clear file");
        assert_eq!(Sealer::new(None).seal(b"x").unwrap(), b"x");
    }
}
