// SPDX-License-Identifier: MIT
// Apps as Pastille names them on Linux: by their window class in lower case (what the former
// Linux app kept, so the apps already left out stay left out), with the name people know.

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

/** The app of the window in front, with that window's title; null when no window has the focus. */
export function frontApp() {
    const window = global.display.focus_window;
    if (!window) return null;
    const wmClass = window.get_wm_class() ?? window.get_gtk_application_id() ?? '';
    if (!wmClass) return null;
    const app = Shell.WindowTracker.get_default().get_window_app(window);
    return {name: app?.get_name() ?? wmClass, bundle: wmClass.toLowerCase(), title: window.get_title() ?? undefined};
}

/** Brings up the app a copy came from, by its window class; false when no app has that class. */
export function openApp(bundle) {
    const system = Shell.AppSystem.get_default();
    const app = system.lookup_desktop_wmclass(bundle) ?? system.lookup_startup_wmclass(bundle) ??
        system.lookup_app(`${bundle}.desktop`);
    if (!app) return false;
    app.activate();
    return true;
}

export function openUri(uri) {
    Gio.AppInfo.launch_default_for_uri_async(uri, global.create_app_launch_context(0, -1), null, null);
}
