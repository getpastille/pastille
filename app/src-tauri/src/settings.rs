// SPDX-License-Identifier: GPL-2.0-or-later
//! Settings in <app data>/settings.json. The interface edits them; the Rust side applies the parts
//! that act before the interface sees anything: the shortcut, paused recording, excluded apps.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

pub const OPEN_SHORTCUTS: [&str; 4] = ["Cmd+P", "Cmd+Shift+V", "Cmd+Alt+V", "Cmd+Ctrl+V"];
/// Shortcuts offered for capturing text. None is ⌘C or a macOS capture (⇧⌘3, ⇧⌘4, ⇧⌘5, ⌃⇧⌘4).
pub const CAPTURE_SHORTCUTS: [&str; 4] = ["Cmd+Shift+2", "Cmd+Shift+1", "Cmd+Alt+2", "Cmd+Ctrl+2"];
const KEEP_DAYS: [u32; 5] = [0, 1, 7, 30, 90];
const LANGS: [&str; 2] = ["en", "fr"];

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq, Hash)]
pub struct SourceApp {
    pub name: String,
    pub bundle: String,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub lang: String,
    pub open_shortcut: String,
    pub capture_shortcut: String,
    pub keep_days: u32,
    pub clean_links: bool,
    pub rejoin_pdf: bool,
    pub hide_secrets: bool,
    pub excluded_apps: Vec<SourceApp>,
    pub open_at_login: bool,
    pub paused: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            lang: "en".into(),
            open_shortcut: default_shortcut().into(),
            capture_shortcut: default_capture_shortcut().into(),
            keep_days: 0,
            clean_links: true,
            rejoin_pdf: true,
            hide_secrets: true,
            excluded_apps: Vec::new(),
            open_at_login: true,
            paused: false,
        }
    }
}

fn default_shortcut() -> &'static str {
    if cfg!(target_os = "macos") { "Cmd+P" } else { "Ctrl+P" }
}

fn default_capture_shortcut() -> &'static str {
    if cfg!(target_os = "macos") { "Cmd+Shift+2" } else { "Ctrl+Shift+2" }
}

impl Settings {
    /// Replaces each out-of-range value by its default and drops duplicate excluded apps.
    pub fn validated(self) -> Self {
        let defaults = Self::default();
        let mut seen = HashSet::new();
        let excluded_apps = self.excluded_apps.into_iter().filter(|a| seen.insert(a.bundle.clone())).collect();
        let shortcut_ok = OPEN_SHORTCUTS.contains(&self.open_shortcut.as_str()) || self.open_shortcut == default_shortcut();
        let capture_ok = CAPTURE_SHORTCUTS.contains(&self.capture_shortcut.as_str())
            || self.capture_shortcut == default_capture_shortcut();
        Self {
            lang: if LANGS.contains(&self.lang.as_str()) { self.lang } else { defaults.lang },
            open_shortcut: if shortcut_ok { self.open_shortcut } else { defaults.open_shortcut },
            capture_shortcut: if capture_ok { self.capture_shortcut } else { defaults.capture_shortcut },
            keep_days: if KEEP_DAYS.contains(&self.keep_days) { self.keep_days } else { defaults.keep_days },
            excluded_apps,
            ..self
        }
    }

    pub fn excluded_bundles(&self) -> HashSet<String> {
        self.excluded_apps.iter().map(|a| a.bundle.clone()).collect()
    }
}

pub fn path(dir: &Path) -> PathBuf {
    dir.join("settings.json")
}

/// Settings on disk, or the defaults when the file is missing or damaged.
pub fn load(dir: &Path) -> Settings {
    fs::read_to_string(path(dir))
        .ok()
        .and_then(|json| serde_json::from_str::<Settings>(&json).ok())
        .unwrap_or_default()
        .validated()
}

pub fn save(dir: &Path, settings: &Settings) -> Result<(), String> {
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    let tmp = dir.join("settings.json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path(dir)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("pastille-settings-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn missing_or_damaged_file_gives_defaults() {
        let dir = temp_dir("missing");
        assert_eq!(load(&dir), Settings::default());
        fs::write(path(&dir), "{not json").unwrap();
        assert_eq!(load(&dir), Settings::default());
    }

    #[test]
    fn save_then_load_keeps_values_and_fills_new_fields() {
        let dir = temp_dir("roundtrip");
        let mut s = Settings { lang: "fr".into(), keep_days: 7, paused: true, ..Settings::default() };
        s.excluded_apps.push(SourceApp { name: "Safari".into(), bundle: "com.apple.Safari".into() });
        save(&dir, &s).unwrap();
        assert_eq!(load(&dir), s);
        fs::write(path(&dir), r#"{"lang":"fr"}"#).unwrap();
        assert_eq!(load(&dir), Settings { lang: "fr".into(), ..Settings::default() });
    }

    #[test]
    fn out_of_range_values_fall_back() {
        let app = SourceApp { name: "A".into(), bundle: "a".into() };
        let s = Settings {
            lang: "de".into(),
            open_shortcut: "Cmd+Q".into(),
            keep_days: 3,
            excluded_apps: vec![app.clone(), app.clone()],
            ..Settings::default()
        }
        .validated();
        assert_eq!(s.lang, "en");
        assert_eq!(s.open_shortcut, default_shortcut());
        assert_eq!(s.keep_days, 0);
        assert_eq!(s.excluded_apps, vec![app]);
    }

    #[test]
    fn paste_opens_on_cmd_p_and_capture_has_a_shortcut_of_its_own() {
        let s = Settings::default();
        assert_eq!(s.open_shortcut, default_shortcut());
        assert_eq!(s.capture_shortcut, default_capture_shortcut());
        assert_ne!(s.open_shortcut, s.capture_shortcut);
        if cfg!(target_os = "macos") {
            assert_eq!(s.open_shortcut, "Cmd+P");
            assert_eq!(s.capture_shortcut, "Cmd+Shift+2");
        }
    }

    #[test]
    fn capture_never_takes_copy_or_the_system_captures() {
        for taken in ["Cmd+C", "Cmd+Shift+3", "Cmd+Shift+4", "Cmd+Shift+5", "Cmd+Ctrl+Shift+4", "Cmd+P"] {
            assert!(!CAPTURE_SHORTCUTS.contains(&taken), "{taken} must not be offered");
            let s = Settings { capture_shortcut: taken.into(), ..Settings::default() }.validated();
            assert_eq!(s.capture_shortcut, default_capture_shortcut(), "{taken} falls back");
        }
        let chosen = Settings { capture_shortcut: CAPTURE_SHORTCUTS[1].into(), ..Settings::default() }.validated();
        assert_eq!(chosen.capture_shortcut, CAPTURE_SHORTCUTS[1]);
        assert!(CAPTURE_SHORTCUTS.iter().all(|c| !OPEN_SHORTCUTS.contains(c)));
    }
}
