// SPDX-License-Identifier: MIT
//! Settings in <app data>/settings.json. The interface edits them; the Rust side applies the parts
//! that act before the interface sees anything: the shortcut, a pause, excluded apps.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

/// Modifiers a shortcut may hold, each once: Cmd is ⌘ on a Mac, Super the Windows key elsewhere.
const MODIFIERS: [&str; 5] = ["Ctrl", "Alt", "Shift", "Cmd", "Super"];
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
    pub keep_days: u32,
    pub clean_links: bool,
    pub rejoin_pdf: bool,
    pub tidy_ai: bool,
    pub hide_secrets: bool,
    pub excluded_apps: Vec<SourceApp>,
    /// The password apps were added to the excluded ones once (macOS app); kept so it round-trips.
    pub default_apps_added: bool,
    pub open_at_login: bool,
    /// Recording is paused until this time (milliseconds since the epoch); 0 records.
    pub paused_until: u64,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            lang: lang_from(&preferred_languages()).into(),
            open_shortcut: default_shortcut().into(),
            keep_days: 0,
            clean_links: true,
            rejoin_pdf: true,
            tidy_ai: true,
            hide_secrets: true,
            excluded_apps: Vec::new(),
            default_apps_added: false,
            open_at_login: true,
            paused_until: 0,
        }
    }
}

/// The interface language for the system's preferred languages: French when the first one is
/// French, English otherwise.
fn lang_from(preferred: &[String]) -> &'static str {
    let first = preferred.first().map(|l| l.split(['-', '_']).next().unwrap_or_default());
    if first == Some("fr") { "fr" } else { "en" }
}

fn preferred_languages() -> Vec<String> {
    crate::platform::preferred_languages()
}

/// ⇧⌘V on a Mac, as Paste and Raycast use it; Ctrl+P on Linux.
fn default_shortcut() -> &'static str {
    if cfg!(target_os = "macos") { "Cmd+Shift+V" } else { "Ctrl+P" }
}

/// A shortcut that can open Pastille, as the interface writes it ("Ctrl+P", "Shift+Cmd+V"):
/// modifiers once each, at least one besides Shift, then a letter, a digit, F1–F24 or Space.
pub fn is_shortcut(accel: &str) -> bool {
    let parts: Vec<&str> = accel.split('+').collect();
    let Some((key, mods)) = parts.split_last() else { return false };
    let function_key = key.strip_prefix('F').and_then(|n| n.parse::<u8>().ok()).is_some_and(|n| (1..=24).contains(&n))
        && !key[1..].starts_with('0');
    let key_ok = *key == "Space" || function_key || (key.len() == 1 && key.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit()));
    let unique: HashSet<&&str> = mods.iter().collect();
    key_ok
        && unique.len() == mods.len()
        && mods.iter().all(|m| MODIFIERS.contains(m))
        && mods.iter().any(|m| *m != "Shift")
        && !(unique.contains(&"Cmd") && unique.contains(&"Super"))
}

impl Settings {
    /// Replaces each out-of-range value by its default and drops duplicate excluded apps.
    pub fn validated(self) -> Self {
        let defaults = Self::default();
        let mut seen = HashSet::new();
        let excluded_apps = self.excluded_apps.into_iter().filter(|a| seen.insert(a.bundle.clone())).collect();
        let shortcut_ok = is_shortcut(&self.open_shortcut);
        Self {
            lang: if LANGS.contains(&self.lang.as_str()) { self.lang } else { defaults.lang },
            open_shortcut: if shortcut_ok { self.open_shortcut } else { defaults.open_shortcut },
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
        let mut s = Settings { lang: "fr".into(), keep_days: 7, paused_until: 42, ..Settings::default() };
        s.excluded_apps.push(SourceApp { name: "Safari".into(), bundle: "com.apple.Safari".into() });
        save(&dir, &s).unwrap();
        assert_eq!(load(&dir), s);
        fs::write(path(&dir), r#"{"lang":"fr"}"#).unwrap();
        assert_eq!(load(&dir), Settings { lang: "fr".into(), ..Settings::default() });
    }

    #[test]
    fn the_interface_starts_in_the_first_language_of_the_system() {
        let langs = |l: &[&str]| l.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(lang_from(&langs(&["fr-FR", "en-US"])), "fr");
        assert_eq!(lang_from(&langs(&["fr-CA"])), "fr");
        assert_eq!(lang_from(&langs(&["fr"])), "fr");
        assert_eq!(lang_from(&langs(&["en-US", "fr-FR"])), "en");
        assert_eq!(lang_from(&langs(&["de-DE"])), "en");
        assert_eq!(lang_from(&langs(&["frisian"])), "en");
        assert_eq!(lang_from(&[]), "en");
    }

    #[test]
    fn out_of_range_values_fall_back() {
        let app = SourceApp { name: "A".into(), bundle: "a".into() };
        let s = Settings {
            lang: "de".into(),
            open_shortcut: "Hyper+Q".into(),
            keep_days: 3,
            excluded_apps: vec![app.clone(), app.clone()],
            ..Settings::default()
        }
        .validated();
        assert_eq!(s.lang, Settings::default().lang);
        assert_eq!(s.open_shortcut, default_shortcut());
        assert_eq!(s.keep_days, 0);
        assert_eq!(s.excluded_apps, vec![app]);
    }

    #[test]
    fn any_well_formed_shortcut_is_kept() {
        for ok in ["Ctrl+P", "Cmd+Shift+V", "Shift+Cmd+V", "Super+Alt+F12", "Ctrl+Alt+Space", "Ctrl+1"] {
            assert!(is_shortcut(ok), "{ok}");
        }
        for bad in ["", "P", "Shift+P", "Ctrl+Ctrl+P", "Hyper+P", "Ctrl+p", "Cmd+Super+P", "Ctrl+F25", "Ctrl+F05"] {
            assert!(!is_shortcut(bad), "{bad}");
        }
    }
}
