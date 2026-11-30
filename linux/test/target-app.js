// SPDX-License-Identifier: MIT
// A Wayland app for the shell tests: one text field, which it writes to a file at every change,
// so the tests see what a paste typed into a real app. Its window class is "pastille.testtarget".
//   gjs -m target-app.js <out-file>
import Gtk from 'gi://Gtk?version=4.0';
import GLib from 'gi://GLib';

const [out] = ARGV;
const app = new Gtk.Application({application_id: 'pastille.testtarget'});
app.connect('activate', () => {
    const window = new Gtk.ApplicationWindow({application: app, title: 'Pastille test target', default_width: 400, default_height: 200});
    const view = new Gtk.TextView();
    view.buffer.connect('changed', () => {
        GLib.file_set_contents(out, view.buffer.text);
    });
    window.set_child(view);
    window.present();
    view.grab_focus();
    GLib.file_set_contents(out, '');
});
app.run([]);
