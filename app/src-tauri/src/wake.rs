// SPDX-License-Identifier: MIT
//! The palette's interface sleeps when unused: a minute after the palette closes, its web view is
//! let go and macOS takes back its memory (about two thirds of what Pastille uses). Copies made
//! meanwhile wait in the inbox. The next opening loads a new interface, and shows it once it says
//! it is ready; what was asked of it in between (open, a search, the settings) is done then.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use serde_json::Value;
use tauri::{AppHandle, Emitter, Manager, Rect, WebviewWindow, WebviewWindowBuilder};

pub const LABEL: &str = "main";
/// Reopening within this stays instant; after it, the memory is given back.
const SLEEP_AFTER: Duration = Duration::from_secs(60);

/// Whether the interface in the window has loaded and listens.
static READY: AtomicBool = AtomicBool::new(false);
/// Bumped at each opening and closing: a sleep scheduled before is then out of date.
static GENERATION: AtomicU64 = AtomicU64::new(0);
static PENDING: Mutex<Pending> = Mutex::new(Pending { opening: None, events: Vec::new() });

/// Where the palette opens: centred, or under the menu bar icon.
#[derive(Clone, Copy)]
pub enum Opening {
    Here,
    UnderTray(Rect),
}

/// What to do once a waking interface is ready.
struct Pending {
    /// The opening asked for, with when it was asked (ms since the epoch).
    opening: Option<(Opening, u128)>,
    events: Vec<(&'static str, Value)>,
}

/// The palette window when its interface is loaded. Otherwise starts loading one and keeps
/// `opening` for when it is ready, and returns None.
pub fn loaded_or_wake(app: &AppHandle, opening: Option<Opening>, at: u128) -> Option<WebviewWindow> {
    let window = app.get_webview_window(LABEL);
    if window.is_some() && READY.load(Ordering::SeqCst) {
        return window;
    }
    if let (Some(o), Ok(mut p)) = (opening, PENDING.lock()) {
        p.opening = Some((o, at));
    }
    if window.is_none() {
        create(app);
    }
    None
}

/// Sends an event to the interface, now if it listens, or once it has woken up.
pub fn emit(app: &AppHandle, event: &'static str, payload: Value) {
    if app.get_webview_window(LABEL).is_some() && READY.load(Ordering::SeqCst) {
        let _ = app.emit(event, payload);
        return;
    }
    if let Ok(mut p) = PENDING.lock() {
        p.events.push((event, payload));
    }
    if app.get_webview_window(LABEL).is_none() {
        create(app);
    }
}

/// The interface has loaded: opens the palette if that was asked, passes on what waited, and
/// goes back to sleep later when nobody opened it.
pub fn ready(app: &AppHandle) {
    READY.store(true, Ordering::SeqCst);
    let (opening, events) = match PENDING.lock() {
        Ok(mut p) => (p.opening.take(), std::mem::take(&mut p.events)),
        Err(_) => (None, Vec::new()),
    };
    match (opening, app.get_webview_window(LABEL)) {
        (Some((o, at)), Some(w)) => crate::window::open(app, &w, o, at),
        _ => schedule_sleep(app),
    }
    for (event, payload) in events {
        let _ = app.emit(event, payload);
    }
}

/// An opening: whatever sleep was planned no longer applies.
pub fn cancel_sleep() {
    GENERATION.fetch_add(1, Ordering::SeqCst);
}

/// Lets the interface go once the palette has stayed closed for SLEEP_AFTER.
pub fn schedule_sleep(app: &AppHandle) {
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(SLEEP_AFTER);
        if GENERATION.load(Ordering::SeqCst) != generation {
            return;
        }
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let Some(w) = handle.get_webview_window(LABEL) else { return };
            if GENERATION.load(Ordering::SeqCst) == generation && !w.is_visible().unwrap_or(true) {
                READY.store(false, Ordering::SeqCst);
                if let Err(e) = w.destroy() {
                    eprintln!("pastille: interface not let go: {e}");
                }
            }
        });
    });
}

/// The window is gone, whatever closed it: the next opening loads a new interface.
pub fn note_destroyed() {
    READY.store(false, Ordering::SeqCst);
}

fn create(app: &AppHandle) {
    let Some(config) = app.config().app.windows.iter().find(|w| w.label == LABEL).cloned() else {
        return eprintln!("pastille: no palette window in the configuration");
    };
    READY.store(false, Ordering::SeqCst);
    match WebviewWindowBuilder::from_config(app, &config).and_then(|b| b.build()) {
        Ok(w) => crate::window::apply_saved_size(&w),
        Err(e) => eprintln!("pastille: palette not created: {e}"),
    }
}
