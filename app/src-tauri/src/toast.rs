// SPDX-License-Identifier: GPL-2.0-or-later
//! The bubble that says what a capture copied, next to the pointer for two seconds. It never takes
//! the focus: the person stays in the app they were using.

use std::thread;
use std::time::Duration;

use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::capture::Outcome;

pub const TOAST_LABEL: &str = "toast";
const SHOWN: Duration = Duration::from_millis(2000);
const WIDTH: f64 = 260.0;
const HEIGHT: f64 = 46.0;
/// Below and to the right of the pointer, so it does not hide what was just selected.
const OFFSET: (f64, f64) = (14.0, 18.0);

/// Built hidden at start-up, so showing it costs nothing at capture time.
pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let window = WebviewWindowBuilder::new(app, TOAST_LABEL, WebviewUrl::App("toast.html".into()))
        .title("Pastille")
        .inner_size(WIDTH, HEIGHT)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .focused(false)
        .focusable(false)
        .build()?;
    window.set_ignore_cursor_events(true)?;
    Ok(())
}

/// The script that fills the bubble; the page turns it into words in the interface's language.
pub fn script(outcome: &Outcome, lang: &str) -> String {
    let payload = serde_json::json!({ "kind": outcome.kind, "lines": outcome.lines, "lang": lang });
    format!("window.showToast({payload})")
}

fn place_near_pointer(app: &AppHandle, window: &WebviewWindow) {
    let Ok(pointer) = app.cursor_position() else { return };
    let scale = window.scale_factor().unwrap_or(1.0);
    let x = pointer.x + OFFSET.0 * scale;
    let y = pointer.y + OFFSET.1 * scale;
    let _ = window.set_position(PhysicalPosition::new(x, y));
    let _ = window.set_size(LogicalSize::new(WIDTH, HEIGHT));
}

/// Shows what was copied, then hides again.
pub fn show(app: &AppHandle, outcome: &Outcome) {
    let lang = crate::interface_lang(app);
    let js = script(outcome, &lang);
    let handle = app.clone();
    let shown = app.run_on_main_thread(move || {
        let Some(window) = handle.get_webview_window(TOAST_LABEL) else { return };
        place_near_pointer(&handle, &window);
        if let Err(e) = window.eval(&js) {
            eprintln!("pastille: bubble not filled: {e}");
            return;
        }
        let _ = window.show();
    });
    if let Err(e) = shown {
        eprintln!("pastille: bubble not shown: {e}");
        return;
    }
    let handle = app.clone();
    thread::spawn(move || {
        thread::sleep(SHOWN);
        let main = handle.clone();
        let _ = handle.run_on_main_thread(move || {
            if let Some(window) = main.get_webview_window(TOAST_LABEL) {
                let _ = window.hide();
            }
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_bubble_receives_what_was_copied_as_data() {
        let js = script(&Outcome { kind: "text", lines: 4 }, "fr");
        assert!(js.starts_with("window.showToast({"));
        assert!(js.contains(r#""kind":"text""#) && js.contains(r#""lines":4"#) && js.contains(r#""lang":"fr""#));
    }
}
