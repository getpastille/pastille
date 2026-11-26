// SPDX-License-Identifier: GPL-2.0-or-later
//! Clipdeck (app de bureau) : fenêtre « palette » ouverte par un raccourci global,
//! surveillance du presse-papier, collage simulé, lancement au démarrage, icône de barre de menus.

mod clipboard;
mod store;

use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use enigo::{Direction, Enigo, Key, Keyboard, Settings};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
#[cfg(target_os = "macos")]
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use store::Store;

/// Raccourcis par défaut : conventions de chaque système (Cmd+Maj+V sur Mac, Ctrl+P ailleurs).
#[cfg(target_os = "macos")]
const OPEN_SHORTCUT: &str = "Cmd+Shift+V";
#[cfg(not(target_os = "macos"))]
const OPEN_SHORTCUT: &str = "Ctrl+P";
const PASTE_NEXT_SHORTCUT: &str = "CommandOrControl+Shift+B";

struct AppState {
    store: Mutex<Store>,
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
        return Err("chemin d'image refusé".into());
    }
    Ok(store::ocr(&path, &langs))
}

#[tauri::command]
fn shortcuts() -> (String, String) {
    (OPEN_SHORTCUT.into(), PASTE_NEXT_SHORTCUT.into())
}

/// Écrit l'élément, rend la main à l'application précédente, puis envoie Cmd/Ctrl+V.
#[tauri::command]
fn paste(app: AppHandle, state: State<AppState>, text: Option<String>, image_path: Option<String>) -> Result<(), String> {
    if let Some(p) = &image_path {
        if !state.store.lock().map_err(|e| e.to_string())?.owns_image(p) {
            return Err("chemin d'image refusé".into());
        }
    }
    clipboard::write(text, image_path)?;
    hide(&app);
    thread::spawn(|| {
        thread::sleep(Duration::from_millis(150));
        if let Err(e) = send_paste_keys() {
            eprintln!("clipdeck: collage simulé impossible (accessibilité ?): {e}");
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
    // macOS : rend le focus à l'application d'avant (destinataire du collage).
    #[cfg(target_os = "macos")]
    let _ = app.hide();
}

fn show(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.center();
        let _ = w.show();
        let _ = w.set_focus();
        let _ = app.emit("opened", ());
    }
}

fn toggle(app: &AppHandle) {
    let visible = app.get_webview_window("main").and_then(|w| w.is_visible().ok()).unwrap_or(false);
    if visible { hide(app) } else { show(app) }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", format!("Ouvrir Clipdeck ({OPEN_SHORTCUT})"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quitter", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut tray = TrayIconBuilder::new().menu(&menu).tooltip("Clipdeck").on_menu_event(|app, ev| {
        match ev.id().as_ref() {
            "open" => show(app),
            "quit" => app.exit(0),
            _ => {}
        }
    });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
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

            // macOS : lancement au démarrage activé par défaut. Sous Linux, l'extension GNOME
            // s'en charge déjà ; l'app ne s'inscrit pas d'elle-même pour éviter un doublon.
            #[cfg(target_os = "macos")]
            {
                let autostart = app.autolaunch();
                if !autostart.is_enabled().unwrap_or(false) {
                    if let Err(e) = autostart.enable() {
                        eprintln!("clipdeck: lancement au démarrage impossible: {e}");
                    }
                }
            }

            // Ouverte à la main : on montre la palette ; lancée au démarrage (--hidden) : discrète.
            if !std::env::args().any(|a| a == "--hidden") {
                show(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::Focused(false) = event {
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![load_state, save_state, ocr, paste, hide_window, shortcuts])
        .run(tauri::generate_context!())
        .expect("clipdeck: démarrage impossible");
}
