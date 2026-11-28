// SPDX-License-Identifier: MIT
//! The palette window: dropped down under the menu bar icon, by the shortcut as by a click,
//! hidden as soon as it loses the focus, and reopened at the size it was given.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Rect, WebviewWindow};

use crate::wake::{self, Opening, LABEL};

/// Where the palette's size is kept: <app data>/window.json.
static SIZE_FILE: OnceLock<PathBuf> = OnceLock::new();
const MIN_SIZE: (f64, f64) = (320.0, 360.0);
const MAX_SIZE: (f64, f64) = (1200.0, 1400.0);

/// A saved size, kept within what the palette can be; None when the file says nothing usable.
pub fn parse_size(json: &str) -> Option<(f64, f64)> {
    let v: serde_json::Value = serde_json::from_str(json).ok()?;
    let (w, h) = (v.get("width")?.as_f64()?, v.get("height")?.as_f64()?);
    (w.is_finite() && h.is_finite()).then(|| (w.clamp(MIN_SIZE.0, MAX_SIZE.0), h.clamp(MIN_SIZE.1, MAX_SIZE.1)))
}

/// Gives the palette the size it had when it was last closed.
pub fn restore_size(app: &AppHandle, dir: &Path) {
    SIZE_FILE.get_or_init(|| dir.join("window.json"));
    if let Some(w) = app.get_webview_window(LABEL) {
        apply_saved_size(&w);
    }
}

/// The saved size, given to a palette just created, at start or on waking up.
pub fn apply_saved_size(w: &WebviewWindow) {
    let Some(file) = SIZE_FILE.get() else { return };
    if let Some((width, height)) = fs::read_to_string(file).ok().as_deref().and_then(parse_size) {
        let _ = w.set_size(LogicalSize::new(width, height));
    }
}

fn save_size(w: &WebviewWindow) {
    let (Some(file), Ok(size), Ok(scale)) = (SIZE_FILE.get(), w.inner_size(), w.scale_factor()) else { return };
    let logical = size.to_logical::<f64>(scale);
    let json = serde_json::json!({ "width": logical.width.round(), "height": logical.height.round() }).to_string();
    if fs::read_to_string(file).ok().as_deref() != Some(json.as_str()) {
        if let Err(e) = fs::write(file, json) {
            eprintln!("pastille: window size not saved: {e}");
        }
    }
}

/// When the palette hid on losing the focus: a click on the menu bar icon first takes the focus
/// away, and must not reopen at once what it has just closed.
static BLUR_HIDDEN_AT: Mutex<Option<Instant>> = Mutex::new(None);
const REOPEN_GUARD: Duration = Duration::from_millis(300);
const TRAY_GAP: f64 = 6.0;
/// When the palette was last shown: macOS can report a loss of focus while it activates an app
/// that has no Dock icon, which must not close the palette it is opening.
static REVEALED_AT: Mutex<Option<Instant>> = Mutex::new(None);
const SETTLE: Duration = Duration::from_millis(300);

fn epoch_ms() -> u128 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
}

/// Shows the window; the interface measures from `at`, when the opening was asked, how long it
/// took to be ready, waking up included.
fn reveal(app: &AppHandle, w: &WebviewWindow, at: u128) {
    wake::cancel_sleep();
    if let Ok(mut t) = REVEALED_AT.lock() {
        *t = Some(Instant::now());
    }
    let _ = w.show();
    let _ = w.set_focus();
    let _ = app.emit("opened", serde_json::json!({ "at": at }));
}

/// Opens the palette where a click on the icon opens it; centred when the icon cannot be located.
pub fn show(app: &AppHandle) {
    let at = epoch_ms();
    if let Some(w) = wake::loaded_or_wake(app, Some(Opening::Here), at) {
        open(app, &w, Opening::Here, at);
    }
}

/// Places and shows a loaded palette.
pub fn open(app: &AppHandle, w: &WebviewWindow, opening: Opening, at: u128) {
    let icon = match opening {
        Opening::UnderTray(icon) => Some(icon),
        Opening::Here => app.tray_by_id(crate::tray::TRAY_ID).and_then(|t| t.rect().ok().flatten()),
    };
    match icon {
        Some(icon) => place_under(app, w, icon),
        None => {
            let _ = w.center();
        }
    }
    reveal(app, w, at);
}

pub fn hide(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        save_size(&w);
        let _ = w.hide();
        wake::schedule_sleep(app);
    }
    // macOS: gives the focus back to the previous app, which receives the paste.
    #[cfg(target_os = "macos")]
    let _ = app.hide();
}

/// The palette loses the focus: it closes, keeping its size, and leaves the focus where it went.
pub fn forget_focus(w: &tauri::Window) {
    if let Some(webview) = w.app_handle().get_webview_window(w.label()) {
        save_size(&webview);
    }
    let _ = w.hide();
    wake::schedule_sleep(w.app_handle());
}

pub fn toggle(app: &AppHandle) {
    let visible = app.get_webview_window(LABEL).and_then(|w| w.is_visible().ok()).unwrap_or(false);
    if visible { hide(app) } else { show(app) }
}

/// Whether a loss of focus now is the palette really being left, not the activation settling.
pub fn should_hide_on_blur() -> bool {
    REVEALED_AT.lock().ok().and_then(|t| *t).is_none_or(|t| t.elapsed() >= SETTLE)
}

pub fn note_blur_hide() {
    if let Ok(mut t) = BLUR_HIDDEN_AT.lock() {
        *t = Some(Instant::now());
    }
}

fn just_hidden_by_blur() -> bool {
    BLUR_HIDDEN_AT.lock().ok().and_then(|t| *t).is_some_and(|t| t.elapsed() < REOPEN_GUARD)
}

/// Drops the palette down under the menu bar icon, inside the screen.
pub fn show_under_tray(app: &AppHandle, icon: Rect) {
    if app.get_webview_window(LABEL).is_some_and(|w| w.is_visible().unwrap_or(false)) {
        hide(app);
        return;
    }
    if just_hidden_by_blur() {
        return;
    }
    let at = epoch_ms();
    if let Some(w) = wake::loaded_or_wake(app, Some(Opening::UnderTray(icon)), at) {
        open(app, &w, Opening::UnderTray(icon), at);
    }
}

/// Puts the palette under the menu bar icon, centred on it and inside the screen.
fn place_under(app: &AppHandle, w: &WebviewWindow, icon: Rect) {
    let scale = w.scale_factor().unwrap_or(1.0);
    let pos = icon.position.to_physical::<f64>(scale);
    let size = icon.size.to_physical::<f64>(scale);
    let win = w.outer_size().unwrap_or_default();
    let mut x = pos.x + size.width / 2.0 - f64::from(win.width) / 2.0;
    let y = pos.y + size.height + TRAY_GAP * scale;
    if let Ok(Some(m)) = app.monitor_from_point(pos.x, pos.y) {
        let left = f64::from(m.position().x);
        let right = left + f64::from(m.size().width) - f64::from(win.width);
        x = x.clamp(left, right.max(left));
    }
    let _ = w.set_position(PhysicalPosition::new(x, y));
}

#[cfg(test)]
mod tests {
    use super::parse_size;

    #[test]
    fn a_saved_size_is_kept_within_bounds() {
        assert_eq!(parse_size(r#"{"width":500,"height":600}"#), Some((500.0, 600.0)));
        assert_eq!(parse_size(r#"{"width":10,"height":9000}"#), Some((320.0, 1400.0)));
        assert_eq!(parse_size("{}"), None);
        assert_eq!(parse_size("not json"), None);
    }
}
