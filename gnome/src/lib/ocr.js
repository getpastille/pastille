// OCR sur la machine via tesseract (aucun appel réseau). Facultatif.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export function ocrAvailable() {
    return GLib.find_program_in_path('tesseract') !== null;
}

/**
 * @param {string} imagePath
 * @param {string} langs ex. 'fra+eng'
 * @returns {Promise<string>} texte reconnu (vide si échec)
 */
export function recognize(imagePath, langs) {
    return new Promise(resolve => {
        try {
            const proc = Gio.Subprocess.new(
                ['nice', '-n', '15', 'tesseract', imagePath, 'stdout', '-l', langs || 'eng', '--psm', '3'],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            proc.communicate_utf8_async(null, null, (p, res) => {
                try {
                    const [, stdout] = p.communicate_utf8_finish(res);
                    resolve(p.get_successful() ? (stdout ?? '').replace(/\s+/g, ' ').trim() : '');
                } catch {
                    resolve('');
                }
            });
        } catch {
            resolve('');
        }
    });
}
