// SPDX-License-Identifier: MIT
//! The menu bar icon: a template glyph that follows the theme, a check after each paste, and a
//! short menu.

use std::thread;
use std::time::Duration;

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::{interface, window};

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

/// The glyph as the menu bar shows it. macOS tints a template image to its theme; GNOME's top bar
/// is dark in every theme, so on Linux the black glyph is drawn white.
fn glyph(bytes: &'static [u8]) -> tauri::Result<Image<'static>> {
    let image = Image::from_bytes(bytes)?;
    if cfg!(target_os = "linux") {
        let white: Vec<u8> = image.rgba().chunks_exact(4).flat_map(|p| [255, 255, 255, p[3]]).collect();
        return Ok(Image::new_owned(white, image.width(), image.height()));
    }
    Ok(image)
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
            "pause" => crate::toggle_pause(app),
            "settings" => {
                window::show(app);
                interface::emit(app, "open-settings", serde_json::Value::Null);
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

/// The menu entries in the interface's language: open, pause or resume, settings, quit. The Rust
/// side keeps them, so they are right even while the interface sleeps.
fn labels(lang: &str, paused: bool) -> [&'static str; 4] {
    match (lang, paused) {
        ("fr", false) => ["Ouvrir Pastille", "Pause d’une heure", "Réglages…", "Quitter Pastille"],
        ("fr", true) => ["Ouvrir Pastille", "Reprendre", "Réglages…", "Quitter Pastille"],
        (_, false) => ["Open Pastille", "Pause for an hour", "Settings…", "Quit Pastille"],
        (_, true) => ["Open Pastille", "Resume recording", "Settings…", "Quit Pastille"],
    }
}

pub fn set_labels(app: &AppHandle, lang: &str, paused: bool) {
    let items = app.state::<TrayItems>();
    for (item, text) in [&items.open, &items.pause, &items.settings, &items.quit].into_iter().zip(labels(lang, paused)) {
        if let Err(e) = item.set_text(text) {
            eprintln!("pastille: menu entry not renamed: {e}");
        }
    }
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

#[cfg(test)]
mod tests {
    use super::labels;

    #[test]
    fn the_menu_speaks_the_interface_language_and_offers_what_the_pause_allows() {
        assert_eq!(labels("en", false), ["Open Pastille", "Pause for an hour", "Settings…", "Quit Pastille"]);
        assert_eq!(labels("fr", true), ["Ouvrir Pastille", "Reprendre", "Réglages…", "Quitter Pastille"]);
        assert_eq!(labels("de", false), labels("en", false));
    }
}
