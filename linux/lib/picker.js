// SPDX-License-Identifier: MIT
// A folder picked by the person (TASK-37): GNOME Shell cannot show a GTK dialog itself, so a small
// GTK 4 process does (linux/picker/folder.js, GtkFileDialog) and prints the folder chosen.

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');

const WORDS = {
    en: {export: ['Export the board to', 'Export'], import: ['Import the board of a folder', 'Import']},
    fr: {export: ['Exporter le tableau dans', 'Exporter'], import: ['Importer le tableau d’un dossier', 'Importer']},
};

/** The folder picked for `mode` ('export' or 'import'), or null when cancelled or impossible. */
export async function pickFolder(mode, lang, argv) {
    const [title, accept] = (WORDS[lang] ?? WORDS.en)[mode] ?? WORDS.en.import;
    const proc = Gio.Subprocess.new([...argv, title, accept], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    const [stdout] = await proc.communicate_utf8_async(null, null);
    const path = (stdout ?? '').trim();
    return proc.get_successful() && GLib.path_is_absolute(path) && !path.includes('\n') ? path : null;
}
