// SPDX-License-Identifier: GPL-2.0-or-later
//! The palette window: dropped down under the menu bar icon, by the shortcut as by a click,
//! and hidden as soon as it loses the focus.

use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, Rect, WebviewWindow};

/// The palette's window label; the capture bubble is another window.
pub const MAIN: &str = "main";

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

/// Shows the window; the interface measures from `at` how long it took to be ready.
fn reveal(app: &AppHandle, w: &WebviewWindow) {
    let at = epoch_ms();
    if let Ok(mut t) = REVEALED_AT.lock() {
        *t = Some(Instant::now());
    }
    let _ = w.show();
    let _ = w.set_focus();
    let _ = app.emit("opened", serde_json::json!({ "at": at }));
}

/// Opens the palette where a click on the icon opens it; centred when the icon cannot be located.
pub fn show(app: &AppHandle) {
    let Some(w) = app.get_webview_window(MAIN) else { return };
    match app.tray_by_id(crate::tray::TRAY_ID).and_then(|t| t.rect().ok().flatten()) {
        Some(icon) => place_under(app, &w, icon),
        None => {
            let _ = w.center();
        }
    }
    reveal(app, &w);
}

pub fn hide(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(MAIN) {
        let _ = w.hide();
    }
    // macOS: gives the focus back to the previous app, which receives the paste.
    #[cfg(target_os = "macos")]
    let _ = app.hide();
}

pub fn toggle(app: &AppHandle) {
    let visible = app.get_webview_window(MAIN).and_then(|w| w.is_visible().ok()).unwrap_or(false);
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
    let Some(w) = app.get_webview_window(MAIN) else { return };
    if w.is_visible().unwrap_or(false) {
        hide(app);
        return;
    }
    if just_hidden_by_blur() {
        return;
    }
    place_under(app, &w, icon);
    reveal(app, &w);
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
