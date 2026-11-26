// Accès au presse-papier depuis GNOME Shell (Wayland compris) et collage simulé.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import {classify, parseUriList} from './core/classify.js';

const CLIP = St.ClipboardType.CLIPBOARD;
const MAX_TEXT = 200_000;
const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const FILE_MIMES = ['x-special/gnome-copied-files', 'text/uri-list'];
const SECRET_MIMES = ['x-kde-passwordManagerHint'];
const TERMINAL_RE = /terminal|kitty|alacritty|wezterm|tilix|konsole|ptyxis|terminator|foot|xterm|ghostty/i;
const HELD_MODS = Clutter.ModifierType.SHIFT_MASK | Clutter.ModifierType.CONTROL_MASK |
    Clutter.ModifierType.MOD1_MASK | Clutter.ModifierType.SUPER_MASK | Clutter.ModifierType.MOD4_MASK;

const clip = () => St.Clipboard.get_default();

/**
 * Lit un type MIME et copie les octets DANS la callback : St ne prête le GLib.Bytes
 * que pendant l'appel (transfer none). Le lire après un await = mémoire libérée,
 * ce qui fait planter GNOME Shell (signal 11).
 * @returns {Promise<Uint8Array|null>}
 */
const getContent = mime => new Promise(resolve =>
    clip().get_content(CLIP, mime, (_c, bytes) => {
        try {
            resolve(bytes && bytes.get_size() > 0 ? new Uint8Array(bytes.toArray()) : null);
        } catch (e) {
            logError(e, `Clipdeck: lecture ${mime}`);
            resolve(null);
        }
    }));

const getText = () => new Promise(resolve =>
    clip().get_text(CLIP, (_c, text) => resolve(text)));

const sha = data => GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, data);

export function focusedWmClass() {
    return global.display.focus_window?.get_wm_class() ?? '';
}

/**
 * Lit le contenu courant du presse-papier.
 * @returns {Promise<null|{kind, text, hash, uris?, imageBytes?}>}
 */
export async function readClipboard() {
    const mimes = clip().get_mimetypes(CLIP) ?? [];
    if (mimes.some(m => SECRET_MIMES.includes(m)))
        return null;

    const fileMime = FILE_MIMES.find(m => mimes.includes(m));
    if (fileMime) {
        const data = await getContent(fileMime);
        const uris = data ? parseUriList(new TextDecoder().decode(data)) : [];
        if (uris.length)
            return {kind: 'file', text: '', uris, hash: sha(uris.join('\n'))};
    }

    if (mimes.includes('image/png')) {
        const data = await getContent('image/png');
        if (data?.length && data.length <= MAX_IMAGE_BYTES)
            return {kind: 'image', text: '', imageBytes: data, hash: sha(data)};
    }

    const text = await getText();
    if (!text || !text.trim() || text.length > MAX_TEXT)
        return null;
    return {kind: classify({text}), text, hash: sha(new TextEncoder().encode(text))};
}

/** Remplit le presse-papier avec un élément de Clipdeck. */
export function writeClipboard(item, readImage, textOverride) {
    if (item.kind === 'image' && item.imagePath) {
        const data = readImage(item.imagePath);
        if (data)
            clip().set_content(CLIP, 'image/png', new GLib.Bytes(data));
        return;
    }
    if (item.kind === 'file' && item.uris?.length) {
        const payload = new TextEncoder().encode(['copy', ...item.uris].join('\n'));
        clip().set_content(CLIP, 'x-special/gnome-copied-files', new GLib.Bytes(payload));
        return;
    }
    clip().set_text(CLIP, textOverride ?? item.text);
}

/** Surveille les changements de propriétaire du presse-papier. */
export function watchClipboard(onChange) {
    const selection = global.display.get_selection();
    const id = selection.connect('owner-changed', (_s, type) => {
        if (type === Meta.SelectionType.SELECTION_CLIPBOARD)
            onChange();
    });
    return () => selection.disconnect(id);
}

export class Paster {
    constructor() {
        const seat = Clutter.get_default_backend().get_default_seat();
        this._kbd = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        this._timeouts = new Set();
    }

    _later(ms, fn) {
        const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._timeouts.delete(id);
            return fn();
        });
        this._timeouts.add(id);
    }

    _key(keyval, pressed) {
        const state = pressed ? Clutter.KeyState.PRESSED : Clutter.KeyState.RELEASED;
        this._kbd.notify_keyval(GLib.get_monotonic_time(), keyval, state);
    }

    /** Attend que l'utilisateur relâche ses modificateurs (raccourci), puis colle. */
    paste({delayMs = 120, maxWaitMs = 2000} = {}) {
        const start = GLib.get_monotonic_time();
        this._later(delayMs, () => {
            const [, , mods] = global.get_pointer();
            const waited = (GLib.get_monotonic_time() - start) / 1000;
            if ((mods & HELD_MODS) && waited < maxWaitMs)
                return GLib.SOURCE_CONTINUE;
            const terminal = TERMINAL_RE.test(focusedWmClass());
            this._key(Clutter.KEY_Control_L, true);
            if (terminal)
                this._key(Clutter.KEY_Shift_L, true);
            this._key(Clutter.KEY_v, true);
            this._key(Clutter.KEY_v, false);
            if (terminal)
                this._key(Clutter.KEY_Shift_L, false);
            this._key(Clutter.KEY_Control_L, false);
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        this._timeouts.forEach(id => GLib.source_remove(id));
        this._timeouts.clear();
        this._kbd = null;
    }
}
