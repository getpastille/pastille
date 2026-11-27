// SPDX-License-Identifier: GPL-2.0-or-later
//! Clipdeck desktop app: a palette window opened by a global shortcut, clipboard watching,
//! simulated paste, launch at login, and a menu bar icon.

mod clipboard;
mod store;

use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use enigo::{Direction, Enigo, Key, Keyboard, Settings};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, Rect, State, WebviewWindow, WindowEvent, Wry};
use tauri_plugin_autostart::MacosLauncher;
#[cfg(target_os = "macos")]
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use store::Store;

/// Opening shortcut: Cmd+P on macOS, Ctrl+P elsewhere (it takes over Print in the other apps).
#[cfg(target_os = "macos")]
const OPEN_SHORTCUT: &str = "Cmd+P";
#[cfg(not(target_os = "macos"))]
const OPEN_SHORTCUT: &str = "Ctrl+P";
const PASTE_NEXT_SHORTCUT: &str = "CommandOrControl+Shift+B";

/// When the palette hid on losing the focus: a click on the menu bar icon first takes the focus
/// away, and must not reopen at once what it has just closed.
static BLUR_HIDDEN_AT: Mutex<Option<Instant>> = Mutex::new(None);
const REOPEN_GUARD: Duration = Duration::from_millis(300);
const TRAY_GAP: f64 = 6.0;

struct AppState {
    store: Mutex<Store>,
}

/// Menu bar menu entries, renamed when the interface changes language.
struct TrayItems {
    open: MenuItem<Wry>,
    quit: MenuItem<Wry>,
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
fn ocr(state: State<AppState>, path: String, langs: String) -> Result<String, String> {
    let owned = state.store.lock().map_err(|e| e.to_string())?.owns_image(&path);
    if !owned {
        return Err(IMAGE_REFUSED.into());
    }
    Ok(store::ocr(&path, &langs))
}

#[tauri::command]
fn shortcuts() -> (String, String) {
    (OPEN_SHORTCUT.into(), PASTE_NEXT_SHORTCUT.into())
}

#[tauri::command]
fn set_tray_labels(items: State<TrayItems>, open: String, quit: String) -> Result<(), String> {
    items.open.set_text(open).map_err(|e| e.to_string())?;
    items.quit.set_text(quit).map_err(|e| e.to_string())
}

/// Time for the previous app to take the focus back before it receives Cmd+V.
const PASTE_DELAY: Duration = Duration::from_millis(150);

const IMAGE_REFUSED: &str = "image path refused";

fn check_image(state: &State<AppState>, image_path: &Option<String>) -> Result<(), String> {
    match image_path {
        Some(p) if !state.store.lock().map_err(|e| e.to_string())?.owns_image(p) => Err(IMAGE_REFUSED.into()),
        _ => Ok(()),
    }
}

/// Puts the item on the clipboard and nothing else.
#[tauri::command]
fn copy(state: State<AppState>, text: Option<String>, image_path: Option<String>) -> Result<(), String> {
    check_image(&state, &image_path)?;
    clipboard::write(text, image_path)
}

/// Writes the item, gives the focus back to the previous app, then sends Cmd/Ctrl+V.
#[tauri::command]
fn paste(app: AppHandle, state: State<AppState>, text: Option<String>, image_path: Option<String>) -> Result<(), String> {
    check_image(&state, &image_path)?;
    clipboard::write(text, image_path)?;
    hide(&app);
    // The keys go out from the main thread: on macOS, reading the keyboard layout anywhere
    // else aborts the process (HIToolbox asserts the main queue).
    thread::spawn(move || {
        thread::sleep(PASTE_DELAY);
        let sent = app.run_on_main_thread(|| {
            if let Err(e) = send_paste_keys() {
                eprintln!("clipdeck: simulated paste failed (Accessibility permission?): {e}");
            }
        });
        if let Err(e) = sent {
            eprintln!("clipdeck: simulated paste not scheduled: {e}");
        }
    });
    Ok(())
}

fn send_paste_keys() -> Result<(), String> {
    let mut enigo = Enigo::new(&Settings::default()).map_err(|e| e.to_string())?;
    let modifier = if cfg!(target_os = "macos") { Key::Meta } else { Key::Control };
    enigo.key(modifier, Direction::Press).map_err(|e| e.to_string())?;
    enigo.key(Key::Unicode('v'), Direction::Click).map_err(|e| e.to_string())?;
    enigo.key(modifier, Direction::Release).map_err(|e| e.to_string())
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    hide(&app);
}

fn hide(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
    // macOS: gives the focus back to the previous app, which receives the paste.
    #[cfg(target_os = "macos")]
    let _ = app.hide();
}

fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.center();
        reveal(app, &w);
    }
}

fn reveal(app: &AppHandle, w: &WebviewWindow) {
    let _ = w.show();
    let _ = w.set_focus();
    let _ = app.emit("opened", ());
}

fn just_hidden_by_blur() -> bool {
    BLUR_HIDDEN_AT.lock().ok().and_then(|t| *t).is_some_and(|t| t.elapsed() < REOPEN_GUARD)
}

/// Drops the palette down under the menu bar icon, inside the screen.
fn show_under_tray(app: &AppHandle, icon: Rect) {
    let Some(w) = app.get_webview_window("main") else { return };
    if w.is_visible().unwrap_or(false) {
        hide(app);
        return;
    }
    if just_hidden_by_blur() {
        return;
    }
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
    reveal(app, &w);
}

fn toggle(app: &AppHandle) {
    let visible = app.get_webview_window("main").and_then(|w| w.is_visible().ok()).unwrap_or(false);
    if visible { hide(app) } else { show(app) }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", format!("Open Clipdeck ({OPEN_SHORTCUT})"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut tray = TrayIconBuilder::new()
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("Clipdeck")
        .on_menu_event(|app, ev| match ev.id().as_ref() {
            "open" => show(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, rect, .. } = event {
                show_under_tray(tray.app_handle(), rect);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    app.manage(TrayItems { open, quit });
    Ok(())
}

fn setup_shortcuts(app: &AppHandle) -> Result<(), String> {
    let open: Shortcut = OPEN_SHORTCUT.parse().map_err(|e| format!("{e:?}"))?;
    let next: Shortcut = PASTE_NEXT_SHORTCUT.parse().map_err(|e| format!("{e:?}"))?;
    app.global_shortcut()
        .on_shortcuts([open, next], move |app, shortcut, event| {
            if event.state != ShortcutState::Pressed {
                return;
            }
            if *shortcut == open {
                toggle(app);
            } else {
                let _ = app.emit("paste-next", ());
            }
        })
        .map_err(|e| e.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show(app)))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let store = Store::open(app.path().app_data_dir()?)?;
            clipboard::spawn_watcher(app.handle().clone(), store.images_dir.clone());
            app.manage(AppState { store: Mutex::new(store) });

            setup_tray(app.handle())?;
            setup_shortcuts(app.handle())?;

            // macOS: launch at login is on by default. On Linux the GNOME extension does it
            // already, so the app does not register itself, to avoid a duplicate.
            #[cfg(target_os = "macos")]
            {
                let autostart = app.autolaunch();
                if !autostart.is_enabled().unwrap_or(false) {
                    if let Err(e) = autostart.enable() {
                        eprintln!("clipdeck: launch at login failed: {e}");
                    }
                }
            }

            // Opened by hand: show the palette; launched at login (--hidden): stay quiet.
            if !std::env::args().any(|a| a == "--hidden") {
                show(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Focused(false) = event {
                if window.is_visible().unwrap_or(false) {
                    if let Ok(mut t) = BLUR_HIDDEN_AT.lock() {
                        *t = Some(Instant::now());
                    }
                }
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![load_state, save_state, ocr, copy, paste, hide_window, shortcuts, set_tray_labels])
        .run(tauri::generate_context!())
        .expect("clipdeck: could not start");
}
