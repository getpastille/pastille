// SPDX-License-Identifier: MIT
// The folder picker of the GNOME extension (TASK-37), run as a process of its own: GNOME Shell
// cannot show a GTK window itself. Prints the folder picked, or nothing when the person cancels.
// Usage: gjs -m folder.js <title> <accept label>

import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';

const [title, accept] = ARGV;
Gtk.init();
const loop = GLib.MainLoop.new(null, false);
const dialog = new Gtk.FileDialog({title, accept_label: accept, modal: true});
dialog.select_folder(null, null, (_dialog, result) => {
    try {
        const path = dialog.select_folder_finish(result)?.get_path();
        if (path) print(path);
    } catch {
        // Cancelled: nothing printed, nothing done.
    }
    loop.quit();
});
loop.run();
