// SPDX-License-Identifier: MIT
// The text of images, read by Tesseract when it is installed, in a process of its own: a large
// image never holds up the shell. French and English, when their data is there.

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_async', 'communicate_finish');

const WANTED = ['fra', 'eng'];

/** One line per line of text, without the blank lines and the page's form feed. */
export const cleanLines = text => text.split('\n').map(l => l.trim()).filter(l => l && l !== '\f').join('\n');

export class Ocr {
    constructor(log = () => {}) {
        this.log = log;
        this.langs = null;
    }

    /** The languages Tesseract can read here, asked once. */
    async languages() {
        if (this.langs) return this.langs;
        if (!GLib.find_program_in_path('tesseract')) {
            this.langs = [];
            return this.langs;
        }
        try {
            const proc = Gio.Subprocess.new(['tesseract', '--list-langs'],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            const [out] = await proc.communicate_async(null, null);
            const listed = new TextDecoder().decode(out?.toArray() ?? new Uint8Array()).split('\n').map(l => l.trim());
            this.langs = WANTED.filter(l => listed.includes(l));
        } catch (e) {
            this.log('warn', `tesseract: ${e.message}`);
            this.langs = [];
        }
        return this.langs;
    }

    async engine() {
        return (await this.languages()).length ? 'tesseract' : 'none';
    }

    /** The text of a PNG; empty when there is none or Tesseract is missing. */
    async text(png) {
        const langs = await this.languages();
        if (!langs.length) return '';
        try {
            const proc = Gio.Subprocess.new(['tesseract', 'stdin', 'stdout', '-l', langs.join('+')],
                Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            const [out] = await proc.communicate_async(new GLib.Bytes(png), null);
            return cleanLines(new TextDecoder().decode(out?.toArray() ?? new Uint8Array()));
        } catch (e) {
            this.log('warn', `tesseract: ${e.message}`);
            return '';
        }
    }
}
