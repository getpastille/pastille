// SPDX-License-Identifier: MIT
//! The menu bar icon: a template glyph that follows the theme, a check after each paste, and a
//! short menu.

use std::collections::HashMap;
use std::thread;
use std::time::Duration;

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::{wake, window};

pub const TRAY_ID: &str = "main";
const CHECK_MS: u64 = 700;
static GLYPH: &[u8] = include_bytes!("../icons/tray.png");
static CHECK: &[u8] = include_bytes!("../icons/tray-check.png");

/// Menu entries, renamed when the interface changes language.
pub struct TrayItems {
    open: MenuItem<Wry>,
    pause: MenuItem<Wry>,
    settings: MenuItem<Wry>,
    quit: MenuItem<Wry>,
}

fn glyph(bytes: &'static [u8]) -> tauri::Result<Image<'static>> {
    Image::from_bytes(bytes)
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Pastille", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", "Pause for an hour", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Pastille", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &pause, &settings, &quit])?;
    TrayIconBuilder::with_id(TRAY_ID)
        .icon(glyph(GLYPH)?)
        .icon_as_template(true)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("Pastille")
        .on_menu_event(|app, ev| match ev.id().as_ref() {
            "open" => window::show(app),
            "pause" => wake::emit(app, "toggle-pause", serde_json::Value::Null),
            "settings" => {
                window::show(app);
                wake::emit(app, "open-settings", serde_json::Value::Null);
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, rect, .. } = event {
                window::show_under_tray(tray.app_handle(), rect);
            }
        })
        .build(app)?;
    app.manage(TrayItems { open, pause, settings, quit });
    Ok(())
}

fn tray(app: &AppHandle) -> Option<TrayIcon> {
    app.tray_by_id(TRAY_ID)
}

pub fn set_labels(app: &AppHandle, labels: &HashMap<String, String>) -> Result<(), String> {
    let items = app.state::<TrayItems>();
    for (key, item) in [("open", &items.open), ("pause", &items.pause), ("settings", &items.settings), ("quit", &items.quit)] {
        if let Some(text) = labels.get(key) {
            item.set_text(text).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Shows a check for a moment after a paste.
pub fn show_pasted(app: &AppHandle) -> Result<(), String> {
    let Some(icon) = tray(app) else { return Ok(()) };
    icon.set_icon(Some(glyph(CHECK).map_err(|e| e.to_string())?)).map_err(|e| e.to_string())?;
    let _ = icon.set_icon_as_template(true);
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(CHECK_MS));
        if let (Some(icon), Ok(image)) = (tray(&app), glyph(GLYPH)) {
            let _ = icon.set_icon(Some(image));
            let _ = icon.set_icon_as_template(true);
        }
    });
    Ok(())
}
