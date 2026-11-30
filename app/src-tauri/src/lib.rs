// SPDX-License-Identifier: MIT
//! Pastille desktop app: a palette opened by a global shortcut or the menu bar icon, clipboard
//! watching with privacy filters, simulated paste, opening at login, pastille:// links.
//! macOS and Linux: each platform's clipboard, front app and text recognition are in `platform`.

#[cfg(not(any(target_os = "macos", target_os = "linux")))]
compile_error!("Pastille runs on macOS and Linux.");

mod clipboard;
#[cfg(target_os = "linux")]
mod gnome;
mod inbox;
mod interface;
mod login;
mod open;
mod seal;
#[cfg_attr(target_os = "macos", path = "macos.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
mod platform;
mod settings;
mod store;
mod tray;
mod window;

use std::path::PathBuf;
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
use std::time::Duration;

use enigo::{Direction, Enigo, Key, Keyboard};
use tauri::{AppHandle, Manager, RunEvent, State, WindowEvent};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use clipboard::{CaptureRules, PasteContent};
use settings::Settings;
use store::Store;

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
    // The images of copies still waiting in the inbox are not in the history yet.
    let keep = [images, store.inbox.image_paths()].concat();
    store.gc_images(&keep).map(|_| ())
}

/// The copies made since the interface last took them, oldest first.
#[tauri::command]
fn take_clips(state: State<AppState>) -> Result<Vec<serde_json::Value>, String> {
    Ok(state.store.lock().map_err(|e| e.to_string())?.inbox.take())
}

#[tauri::command]
fn load_settings(state: State<AppState>) -> Settings {
    state.settings()
}

/// Saves the settings and applies at once what acts outside the interface.
#[tauri::command]
fn save_settings(app: AppHandle, state: State<AppState>, settings: Settings) -> Result<Settings, String> {
    store_settings(&app, &state, settings)
}

/// The pause the menu offers, in milliseconds.
const MENU_PAUSE_MS: u64 = 3_600_000;

/// The menu's pause: an hour without recording, or recording again. Done here, so that it works
/// before the interface has loaded; the interface reads the settings when it loads.
pub(crate) fn toggle_pause(app: &AppHandle) {
    let state = app.state::<AppState>();
    let current = state.settings();
    let now = clipboard::now_ms();
    let paused_until = if current.paused_until > now { 0 } else { now + MENU_PAUSE_MS };
    if let Err(e) = store_settings(app, &state, Settings { paused_until, ..current }) {
        eprintln!("pastille: pause not saved: {e}");
    }
    interface::notify(app, "settings-changed");
}

/// Names the menu entries for these settings, and names them again when their pause ends.
fn apply_tray(app: &AppHandle, settings: &Settings) {
    let now = clipboard::now_ms();
    let paused = settings.paused_until > now;
    tray::set_labels(app, &settings.lang, paused);
    if paused {
        let (app, until) = (app.clone(), settings.paused_until);
        thread::spawn(move || {
            thread::sleep(Duration::from_millis(until - now + 500));
            let current = app.state::<AppState>().settings();
            if current.paused_until == until {
                tray::set_labels(&app, &current.lang, false);
            }
        });
    }
}

fn store_settings(app: &AppHandle, state: &AppState, settings: Settings) -> Result<Settings, String> {
    let next = settings.validated();
    let previous = state.settings();
    settings::save(&state.dir, &next)?;
    if next.open_shortcut != previous.open_shortcut {
        if let Err(e) = register_open(app, &next.open_shortcut, Some(&previous.open_shortcut)) {
            eprintln!("pastille: shortcut {}: {e}", next.open_shortcut);
        }
    }
    apply_capture(state, &next);
    if let Err(e) = login::apply(next.open_at_login) {
        eprintln!("pastille: open at login: {e}");
    }
    *state.settings.lock().map_err(|e| e.to_string())? = next.clone();
    apply_tray(app, &next);
    Ok(next)
}

fn apply_capture(state: &AppState, settings: &Settings) {
    if let Ok(mut rules) = state.rules.write() {
        *rules = CaptureRules { paused_until: settings.paused_until, excluded: settings.excluded_bundles() };
    }
}

#[tauri::command]
fn open_shortcut(state: State<AppState>) -> String {
    state.settings().open_shortcut
}

/// Async, so it runs off the main thread: reading a large image takes up to a second.
#[tauri::command]
async fn ocr(state: State<'_, AppState>, path: String, langs: String) -> Result<String, String> {
    let png = images(&state)?.read_png(&path).map_err(|_| IMAGE_REFUSED.to_string())?;
    Ok(store::ocr(&png, &langs))
}

/// The interface has loaded and drawn itself.
#[tauri::command]
fn ready(app: AppHandle) {
    interface::ready(&app);
}

#[tauri::command]
fn ocr_engine() -> &'static str {
    store::ocr_engine()
}

fn images(state: &AppState) -> Result<store::Images, String> {
    Ok(state.store.lock().map_err(|e| e.to_string())?.images.clone())
}

/// pimg://localhost/<path>: one of the app's images, opened in memory for the interface.
fn serve_image(app: &AppHandle, request: &tauri::http::Request<Vec<u8>>) -> tauri::http::Response<Vec<u8>> {
    // The interface asks for convertFileSrc(path, 'pimg'): the whole path is one encoded segment.
    let raw = request.uri().path();
    let path = percent_decode(raw.strip_prefix('/').unwrap_or(raw));
    let png = app.try_state::<AppState>().ok_or("not started".to_string()).and_then(|s| images(&s)).and_then(|i| i.read_png(&path));
    let builder = tauri::http::Response::builder();
    match png {
        Ok(bytes) => builder.header("Content-Type", "image/png").body(bytes),
        Err(_) => builder.status(404).body(Vec::new()),
    }
    .unwrap_or_default()
}

fn check_image(state: &State<AppState>, clip: &PasteContent) -> Result<(), String> {
    match &clip.image_path {
        Some(p) if !state.store.lock().map_err(|e| e.to_string())?.owns_image(p) => Err(IMAGE_REFUSED.into()),
        _ => Ok(()),
    }
}

#[tauri::command]
fn accessibility_status() -> bool {
    platform::accessibility_trusted()
}

#[tauri::command]
fn open_accessibility_settings() -> Result<(), String> {
    platform::open_accessibility_settings()
}

/// Puts the item on the clipboard and nothing else.
#[tauri::command]
fn copy(state: State<AppState>, clip: PasteContent) -> Result<(), String> {
    check_image(&state, &clip)?;
    clipboard::write(&clip, &images(&state)?)
}

/// Writes the item, gives the focus back to the previous app, then sends Cmd/Ctrl+V.
#[tauri::command]
fn paste(app: AppHandle, state: State<AppState>, clip: PasteContent) -> Result<(), String> {
    check_image(&state, &clip)?;
    if !accessibility_status() {
        return Err(NEEDS_ACCESSIBILITY.into());
    }
    clipboard::write(&clip, &images(&state)?)?;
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
    let modifier = platform::PASTE_MODIFIER;
    enigo.key(modifier, Direction::Press).map_err(|e| e.to_string())?;
    enigo.key(Key::Unicode('v'), Direction::Click).map_err(|e| e.to_string())?;
    enigo.key(modifier, Direction::Release).map_err(|e| e.to_string())
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    window::hide(&app);
}

#[tauri::command]
fn tray_state(app: AppHandle, pasted: bool) -> Result<(), String> {
    if pasted { tray::show_pasted(&app) } else { Ok(()) }
}

/// Opens the web page a copy came from, or else the app it was made in.
#[tauri::command]
fn open_source(url: Option<String>, bundle: Option<String>) -> Result<(), String> {
    match (url.filter(|u| is_web_page(u)), bundle.filter(|b| is_bundle_id(b))) {
        (Some(url), _) => open::page(&url),
        (None, Some(bundle)) => open::app(&bundle),
        _ => Err("no known source".into()),
    }
}

/// Only http(s) addresses, with nothing a command line could read as an option or a second word.
fn is_web_page(url: &str) -> bool {
    (url.starts_with("https://") || url.starts_with("http://")) && !url.chars().any(|c| c.is_whitespace() || c.is_control())
}

fn is_bundle_id(bundle: &str) -> bool {
    !bundle.is_empty() && !bundle.starts_with('-') && bundle.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
}

/// The interface reports an opening slower than 400 ms (Doherty threshold).
#[tauri::command]
fn report_open(ms: u64) {
    eprintln!("pastille: slow opening, {ms} ms");
}

/// Time for the window manager to name the window that took the focus.
#[cfg(target_os = "linux")]
const BLUR_SETTLE: Duration = Duration::from_millis(120);

/// The palette was left: it closes, and leaves the focus where it went.
fn leave(window: &tauri::Window) {
    if window.is_visible().unwrap_or(false) {
        window::note_blur_hide();
    }
    window::forget_focus(window);
}

/// Registers the opening shortcut, replacing the previous one.
fn register_open(app: &AppHandle, accel: &str, previous: Option<&str>) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    if gnome::is_gnome() {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        return gnome::bind(accel, &exe.to_string_lossy());
    }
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

/// pastille://open shows the palette; pastille://search?q=… shows it on that search.
fn open_link(app: &AppHandle, url: &str) {
    let Some(rest) = url.strip_prefix("pastille://") else { return };
    window::show(app);
    if let Some(query) = rest.strip_prefix("search").and_then(|r| r.split_once("q=")).map(|(_, q)| q) {
        let q = percent_decode(query.split('&').next().unwrap_or(""));
        interface::emit(app, "search", serde_json::json!({ "q": q }));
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
    let rules = Arc::new(RwLock::new(CaptureRules { paused_until: current.paused_until, excluded: current.excluded_bundles() }));
    clipboard::spawn_watcher(app.handle().clone(), store.images.clone(), store.inbox.clone(), rules.clone());
    if let Err(e) = login::apply(current.open_at_login) {
        eprintln!("pastille: open at login: {e}");
    }
    let shortcut = current.open_shortcut.clone();
    app.manage(AppState { store: Mutex::new(store), dir, settings: Mutex::new(current), rules });

    tray::setup(app.handle())?;
    apply_tray(app.handle(), &app.state::<AppState>().settings());
    if let Err(e) = register_open(app.handle(), &shortcut, None) {
        eprintln!("pastille: shortcut {shortcut}: {e}");
    }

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
    #[cfg(target_os = "linux")]
    platform::prefer_x11();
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
        // A second launch shows the palette; GNOME's shortcut launches with --toggle.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if args.iter().any(|a| a == "--toggle") { window::toggle(app) } else { window::show(app) }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .register_uri_scheme_protocol("pimg", |ctx, request| serve_image(ctx.app_handle(), &request))
        .setup(start)
        .on_window_event(|window, event| {
            if let WindowEvent::Focused(false) = event {
                if !window::should_hide_on_blur() {
                    return;
                }
                // On Linux a menu of the palette (a <select>) grabs the keyboard and GTK reports a
                // loss of focus: the palette closes only if another window really took it.
                #[cfg(target_os = "linux")]
                {
                    let window = window.clone();
                    thread::spawn(move || {
                        thread::sleep(BLUR_SETTLE);
                        if !platform::focus_is_ours() {
                            let _ = window.clone().run_on_main_thread(move || leave(&window));
                        }
                    });
                }
                #[cfg(not(target_os = "linux"))]
                leave(window);
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_state,
            take_clips,
            load_settings,
            save_settings,
            open_shortcut,
            open_source,
            ocr,
            ocr_engine,
            ready,
            accessibility_status,
            open_accessibility_settings,
            copy,
            paste,
            hide_window,
            tray_state,
            report_open
        ])
        .build(tauri::generate_context!())
        .expect("pastille: could not start")
        .run(|_app, event| {
            // The palette's window is let go while it sleeps: that is not a reason to quit.
            // Quit from the menu asks with an exit code, and goes through.
            if let RunEvent::ExitRequested { code: None, api, .. } = event {
                api.prevent_exit();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{is_bundle_id, is_web_page, percent_decode};

    #[test]
    fn only_web_pages_and_bundle_ids_are_opened() {
        assert!(is_web_page("https://example.org/a?b=1"));
        assert!(!is_web_page("file:///etc/passwd"));
        assert!(!is_web_page("https://a.fr --args"));
        assert!(!is_web_page("javascript:alert(1)"));
        assert!(is_bundle_id("com.apple.mail"));
        assert!(!is_bundle_id("-a Terminal"));
        assert!(!is_bundle_id(""));
    }

    #[test]
    fn links_decode_their_search() {
        assert_eq!(percent_decode("facture%20mars"), "facture mars");
        assert_eq!(percent_decode("caf%C3%A9+cr%C3%A8me"), "café crème");
        assert_eq!(percent_decode("100%"), "100%");
    }
}
