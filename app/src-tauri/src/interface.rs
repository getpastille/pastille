// SPDX-License-Identifier: MIT
//! The palette's interface, as seen from the Rust side. A web view that has never been shown does
//! not run its page: launched at login, Pastille's interface loads only at the first opening.
//! Nothing may wait for it to answer before the palette is shown; events meant for it before it
//! has loaded wait until it says it is ready. What must work before that (the menu, the pause)
//! is done on this side.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde_json::Value;
use tauri::{AppHandle, Emitter};

pub const LABEL: &str = "main";

/// Whether the interface has loaded and listens.
static READY: AtomicBool = AtomicBool::new(false);
/// Events for an interface that has not loaded yet.
static WAITING: Mutex<Vec<(&'static str, Value)>> = Mutex::new(Vec::new());

/// Sends an event to the interface now if it listens, or as soon as it has loaded.
pub fn emit(app: &AppHandle, event: &'static str, payload: Value) {
    if READY.load(Ordering::SeqCst) {
        let _ = app.emit(event, payload);
    } else if let Ok(mut waiting) = WAITING.lock() {
        waiting.push((event, payload));
    }
}

/// Tells a loaded interface something it would read anyway when it loads.
pub fn notify(app: &AppHandle, event: &'static str) {
    if READY.load(Ordering::SeqCst) {
        let _ = app.emit(event, ());
    }
}

/// The interface has loaded: it gets what waited for it.
pub fn ready(app: &AppHandle) {
    READY.store(true, Ordering::SeqCst);
    let waiting = WAITING.lock().map(|mut w| std::mem::take(&mut *w)).unwrap_or_default();
    for (event, payload) in waiting {
        let _ = app.emit(event, payload);
    }
}
