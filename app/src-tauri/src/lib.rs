// SPDX-License-Identifier: GPL-2.0-or-later
//! Pastille desktop app: a palette opened by a global shortcut or the menu bar icon, clipboard
//! watching with privacy filters, simulated paste, opening at login, pastille:// links, and the
//! capture of a screen area's text.

mod capture;
mod clipboard;
mod login;
#[cfg(target_os = "macos")]
mod macos;
mod settings;
mod store;
mod toast;
mod tray;
#[cfg(target_os = "macos")]
mod vision;
mod window;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
use std::time::Duration;

use enigo::{Direction, Enigo, Key, Keyboard};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use clipboard::{CaptureRules, PasteContent};
use settings::Settings;
use store::Store;

const PASTE_NEXT_SHORTCUT: &str = "CommandOrControl+Shift+B";
/// Time for the previous app to take the focus back before it receives Cmd+V.
const PASTE_DELAY: Duration = Duration::from_millis(150);
const IMAGE_REFUSED: &str = "image path refused";
/// Error the interface recognises to explain the Accessibility permission.
const NEEDS_ACCESSIBILITY: &str = "accessibility";

struct AppState {
    store: Mutex<Store>,
    dir: PathBuf,
    settings: Mutex<Settings>,
    rules: Arc<RwLock<CaptureRules>>,
    /// The capture shortcut is held by another app.
    capture_taken: AtomicBool,
}

impl AppState {
    fn settings(&self) -> Settings {
        self.settings.lock().map(|s| s.clone()).unwrap_or_default()
    }
}

#[tauri::command]
fn load_state(state: State<AppState>) -> String {
    state.store.lock().map(|s| s.load()).unwrap_or_default()
}

#[tauri::command]
fn save_state(state: State<AppState>, json: String, images: Vec<String>) -> Result<(), String> {
    let store = state.store.lock().map_err(|e| e.to_string())?;
    store.save(&json)?;
    store.gc_images(&images).map(|_| ())
}

#[tauri::command]
fn load_settings(state: State<AppState>) -> Settings {
    state.settings()
}

/// Saves the settings and applies at once what acts outside the interface.
#[tauri::command]
fn save_settings(app: AppHandle, state: State<AppState>, settings: Settings) -> Result<Settings, String> {
    let next = settings.validated();
    let previous = state.settings();
    settings::save(&state.dir, &next)?;
    if next.capture_shortcut != previous.capture_shortcut {
        let taken = register_capture(&app, &next.capture_shortcut, Some(&previous.capture_shortcut)).is_err();
        state.capture_taken.store(taken, Ordering::SeqCst);
        if let Err(e) = tray::set_capture_shortcut(&app, &next.capture_shortcut) {
            eprintln!("pastille: menu shortcut: {e}");
        }
    }
    if next.open_shortcut != previous.open_shortcut {
        if let Err(e) = register_open(&app, &next.open_shortcut, Some(&previous.open_shortcut)) {
            eprintln!("pastille: shortcut {}: {e}", next.open_shortcut);
        }
    }
    apply_capture(&state, &next);
    if let Err(e) = login::apply(next.open_at_login) {
        eprintln!("pastille: open at login: {e}");
    }
    *state.settings.lock().map_err(|e| e.to_string())? = next.clone();
    Ok(next)
}

fn apply_capture(state: &AppState, settings: &Settings) {
    if let Ok(mut rules) = state.rules.write() {
        *rules = CaptureRules { paused: settings.paused, excluded: settings.excluded_bundles() };
    }
}

#[tauri::command]
fn shortcuts(state: State<AppState>) -> (String, String) {
    (state.settings().open_shortcut, PASTE_NEXT_SHORTCUT.into())
}

#[tauri::command]
fn capture_taken(state: State<AppState>) -> bool {
    state.capture_taken.load(Ordering::SeqCst)
}

#[tauri::command]
fn open_screen_recording_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return macos::open_screen_recording_settings();
    #[cfg(not(target_os = "macos"))]
    Ok(())
}

/// Whether the screen can be read; elsewhere than macOS there is nothing to ask.
pub(crate) fn screen_recording_allowed() -> bool {
    #[cfg(target_os = "macos")]
    return macos::screen_recording_allowed();
    #[cfg(not(target_os = "macos"))]
    true
}

/// The language the interface is shown in, for what Rust shows itself.
pub(crate) fn interface_lang(app: &AppHandle) -> String {
    app.try_state::<AppState>().map(|s| s.settings().lang).unwrap_or_else(|| "en".into())
}

/// Starts a text capture, from the shortcut or the menu bar.
pub(crate) fn start_text_capture(app: &AppHandle) {
    let Some(state) = app.try_state::<AppState>() else { return };
    let images_dir = match state.store.lock() {
        Ok(store) => store.images_dir.clone(),
        Err(e) => return eprintln!("pastille: capture: {e}"),
    };
    capture::capture_text(app, images_dir);
}

#[tauri::command]
fn ocr(state: State<AppState>, path: String, langs: String) -> Result<String, String> {
    let owned = state.store.lock().map_err(|e| e.to_string())?.owns_image(&path);
    if !owned {
        return Err(IMAGE_REFUSED.into());
    }
    Ok(store::ocr(&path, &langs))
}

fn check_image(state: &State<AppState>, clip: &PasteContent) -> Result<(), String> {
    match &clip.image_path {
        Some(p) if !state.store.lock().map_err(|e| e.to_string())?.owns_image(p) => Err(IMAGE_REFUSED.into()),
        _ => Ok(()),
    }
}

#[tauri::command]
fn accessibility_status() -> bool {
    #[cfg(target_os = "macos")]
    return macos::accessibility_trusted();
    #[cfg(not(target_os = "macos"))]
    true
}

#[tauri::command]
fn open_accessibility_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    return macos::open_accessibility_settings();
    #[cfg(not(target_os = "macos"))]
    Ok(())
}

/// Puts the item on the clipboard and nothing else.
#[tauri::command]
fn copy(state: State<AppState>, clip: PasteContent) -> Result<(), String> {
    check_image(&state, &clip)?;
    clipboard::write(&clip)
}

/// Writes the item, gives the focus back to the previous app, then sends Cmd/Ctrl+V.
#[tauri::command]
fn paste(app: AppHandle, state: State<AppState>, clip: PasteContent) -> Result<(), String> {
    check_image(&state, &clip)?;
    if !accessibility_status() {
        return Err(NEEDS_ACCESSIBILITY.into());
    }
    clipboard::write(&clip)?;
    window::hide(&app);
    // The keys go out from the main thread: on macOS, reading the keyboard layout anywhere
    // else aborts the process (HIToolbox asserts the main queue).
    thread::spawn(move || {
        thread::sleep(PASTE_DELAY);
        let sent = app.run_on_main_thread(|| {
            if let Err(e) = send_paste_keys() {
                eprintln!("pastille: simulated paste failed: {e}");
            }
        });
        if let Err(e) = sent {
            eprintln!("pastille: simulated paste not scheduled: {e}");
        }
    });
    Ok(())
}

fn send_paste_keys() -> Result<(), String> {
    let mut enigo = Enigo::new(&enigo::Settings::default()).map_err(|e| e.to_string())?;
    let modifier = if cfg!(target_os = "macos") { Key::Meta } else { Key::Control };
    enigo.key(modifier, Direction::Press).map_err(|e| e.to_string())?;
    enigo.key(Key::Unicode('v'), Direction::Click).map_err(|e| e.to_string())?;
    enigo.key(modifier, Direction::Release).map_err(|e| e.to_string())
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    window::hide(&app);
}

#[tauri::command]
fn tray_labels(app: AppHandle, labels: HashMap<String, String>) -> Result<(), String> {
    tray::set_labels(&app, &labels)
}

#[tauri::command]
fn tray_state(app: AppHandle, stack: usize, pasted: Option<bool>) -> Result<(), String> {
    tray::set_state(&app, stack, pasted.unwrap_or(false))
}

/// The interface reports an opening slower than 400 ms (Doherty threshold).
#[tauri::command]
fn report_open(ms: u64) {
    eprintln!("pastille: slow opening, {ms} ms");
}

/// Registers the opening shortcut, replacing the previous one.
fn register_open(app: &AppHandle, accel: &str, previous: Option<&str>) -> Result<(), String> {
    let shortcuts = app.global_shortcut();
    if let Some(old) = previous.and_then(|p| p.parse::<Shortcut>().ok()) {
        let _ = shortcuts.unregister(old);
    }
    let open: Shortcut = accel.parse().map_err(|e| format!("{e:?}"))?;
    shortcuts
        .on_shortcut(open, |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                window::toggle(app);
            }
        })
        .map_err(|e| e.to_string())
}

/// Registers the capture shortcut, replacing the previous one. Fails when another app holds it.
fn register_capture(app: &AppHandle, accel: &str, previous: Option<&str>) -> Result<(), String> {
    let shortcuts = app.global_shortcut();
    if let Some(old) = previous.and_then(|p| p.parse::<Shortcut>().ok()) {
        let _ = shortcuts.unregister(old);
    }
    let capture: Shortcut = accel.parse().map_err(|e| format!("{e:?}"))?;
    shortcuts
        .on_shortcut(capture, |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                start_text_capture(app);
            }
        })
        .map_err(|e| {
            eprintln!("pastille: capture shortcut {accel}: {e}");
            e.to_string()
        })
}

fn register_paste_next(app: &AppHandle) -> Result<(), String> {
    let next: Shortcut = PASTE_NEXT_SHORTCUT.parse().map_err(|e| format!("{e:?}"))?;
    app.global_shortcut()
        .on_shortcut(next, |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let _ = app.emit("paste-next", ());
            }
        })
        .map_err(|e| e.to_string())
}

/// pastille://open shows the palette; pastille://search?q=… shows it on that search.
fn open_link(app: &AppHandle, url: &str) {
    let Some(rest) = url.strip_prefix("pastille://") else { return };
    window::show(app);
    if let Some(query) = rest.strip_prefix("search").and_then(|r| r.split_once("q=")).map(|(_, q)| q) {
        let q = percent_decode(query.split('&').next().unwrap_or(""));
        let _ = app.emit("search", serde_json::json!({ "q": q }));
    }
}

fn percent_decode(s: &str) -> String {
    let bytes = s.replace('+', " ").into_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        let hex = bytes.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok());
        match (bytes[i], hex) {
            (b'%', Some(b)) => {
                out.push(b);
                i += 3;
            }
            (b, _) => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn start(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(target_os = "macos")]
    app.set_activation_policy(tauri::ActivationPolicy::Accessory);

    let dir = app.path().app_data_dir()?;
    let store = Store::open(dir.clone(), store::history_key())?;
    let current = settings::load(&dir);
    let rules = Arc::new(RwLock::new(CaptureRules { paused: current.paused, excluded: current.excluded_bundles() }));
    clipboard::spawn_watcher(app.handle().clone(), store.images_dir.clone(), rules.clone());
    if let Err(e) = login::apply(current.open_at_login) {
        eprintln!("pastille: open at login: {e}");
    }
    let shortcut = current.open_shortcut.clone();
    let capture_shortcut = current.capture_shortcut.clone();
    app.manage(AppState {
        store: Mutex::new(store),
        dir,
        settings: Mutex::new(current),
        rules,
        capture_taken: AtomicBool::new(false),
    });

    tray::setup(app.handle(), &capture_shortcut)?;
    // The bubble only confirms a capture: Pastille starts without it rather than not at all.
    if let Err(e) = toast::setup(app.handle()) {
        eprintln!("pastille: capture bubble unavailable: {e}");
    }
    let taken = register_capture(app.handle(), &capture_shortcut, None).is_err();
    app.state::<AppState>().capture_taken.store(taken, Ordering::SeqCst);
    if let Err(e) = register_open(app.handle(), &shortcut, None) {
        eprintln!("pastille: shortcut {shortcut}: {e}");
    }
    register_paste_next(app.handle())?;

    let handle = app.handle().clone();
    app.deep_link().on_open_url(move |event| {
        for url in event.urls() {
            open_link(&handle, url.as_str());
        }
    });

    // Opened by hand: show the palette; launched at login (--hidden): stay quiet.
    if !std::env::args().any(|a| a == "--hidden") {
        window::show(app.handle());
    }
    Ok(())
}

pub fn run() {
    if std::env::args().any(|a| a == "--register-login") {
        match login::apply(true) {
            Ok(()) => std::process::exit(0),
            Err(e) => {
                eprintln!("pastille: open at login: {e}");
                std::process::exit(1);
            }
        }
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| window::show(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(start)
        .on_window_event(|window, event| {
            if let WindowEvent::Focused(false) = event {
                if window.label() != window::MAIN || !window::should_hide_on_blur() {
                    return;
                }
                if window.is_visible().unwrap_or(false) {
                    window::note_blur_hide();
                }
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_state,
            load_settings,
            save_settings,
            shortcuts,
            capture_taken,
            open_screen_recording_settings,
            ocr,
            accessibility_status,
            open_accessibility_settings,
            copy,
            paste,
            hide_window,
            tray_labels,
            tray_state,
            report_open
        ])
        .run(tauri::generate_context!())
        .expect("pastille: could not start");
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn links_decode_their_search() {
        assert_eq!(percent_decode("facture%20mars"), "facture mars");
        assert_eq!(percent_decode("caf%C3%A9+cr%C3%A8me"), "café crème");
        assert_eq!(percent_decode("100%"), "100%");
    }
}
