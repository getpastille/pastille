// SPDX-License-Identifier: MIT
//! The palette window: dropped down under the menu bar icon, by the shortcut as by a click,
//! hidden as soon as it loses the focus. Its size is fixed.

use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager, PhysicalPosition, Rect, WebviewWindow};

use crate::interface::{self, LABEL};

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
    if let Ok(mut t) = REVEALED_AT.lock() {
        *t = Some(Instant::now());
    }
    let _ = w.show();
    let _ = w.set_focus();
    #[cfg(target_os = "linux")]
    {
        let window = w.clone();
        let _ = w.run_on_main_thread(move || crate::platform::bring_to_front(&window));
    }
    interface::emit(app, "opened", serde_json::json!({ "at": at }));
}

/// Opens the palette where a click on the icon opens it; centred when the icon cannot be located.
pub fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        open(app, &w, Opening::Here, epoch_ms());
    }
}

/// Where the palette opens: centred, or under the menu bar icon.
#[derive(Clone, Copy)]
enum Opening {
    Here,
    UnderTray(Rect),
}

/// Places and shows the palette.
fn open(app: &AppHandle, w: &WebviewWindow, opening: Opening, at: u128) {
    let icon = match opening {
        Opening::UnderTray(icon) => Some(icon),
        Opening::Here => app.tray_by_id(crate::tray::TRAY_ID).and_then(|t| t.rect().ok().flatten()),
    };
    match icon {
        Some(icon) => place_under(app, w, icon),
        #[cfg(target_os = "linux")]
        None => place_under_top_bar(app, w),
        #[cfg(not(target_os = "linux"))]
        None => {
            let _ = w.center();
        }
    }
    reveal(app, w, at);
}

pub fn hide(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.hide();
    }
    // Gives the focus back to the previous app, which receives the paste. On Linux the window
    // manager does it as the window goes.
    #[cfg(target_os = "macos")]
    let _ = app.hide();
}

/// The palette loses the focus: it closes, and leaves the focus where it went.
pub fn forget_focus(w: &tauri::Window) {
    let _ = w.hide();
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
    if let Some(w) = app.get_webview_window(LABEL) {
        open(app, &w, Opening::UnderTray(icon), epoch_ms());
    }
}

/// GNOME's top bar, in logical pixels: the palette drops down just under it.
#[cfg(target_os = "linux")]
const TOP_BAR: f64 = 32.0;

/// GNOME does not tell where its tray icon is, and under Wayland the pointer is not known to
/// XWayland: the palette drops down under the top bar of the primary screen, on the right, where
/// the icon sits.
#[cfg(target_os = "linux")]
fn place_under_top_bar(app: &AppHandle, w: &WebviewWindow) {
    let Some(monitor) = app.primary_monitor().ok().flatten() else {
        let _ = w.center();
        return;
    };
    let scale = monitor.scale_factor();
    let (pos, size) = (monitor.position(), monitor.size());
    // The inner size: before the first showing GTK reports an outer size with room for shadows.
    let win = w.inner_size().unwrap_or_default();
    let gap = TRAY_GAP * scale;
    let right = f64::from(pos.x) + f64::from(size.width);
    let x = (right - f64::from(win.width) - gap).max(f64::from(pos.x));
    let y = f64::from(pos.y) + (TOP_BAR + TRAY_GAP) * scale;
    let _ = w.set_position(PhysicalPosition::new(x, y));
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
