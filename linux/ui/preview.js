// SPDX-License-Identifier: MIT
// What the preview sheet needs from GNOME to show a copy by its type (app/src/preview.ts): code in
// Pango markup, a file's size, an image's size read from its header without decoding it.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

/** The largest side an image is shown at, in the sheet: a smaller one keeps its own size. */
export const PREVIEW_IMAGE_SIZE = 300;

/** GNOME's palette (Adwaita) for the pieces of code, readable on the palette's dark and light themes. */
const CODE_COLOURS = {keyword: '#c061cb', string: '#e66100', number: '#3584e4', comment: '#9a9996'};

const markupOf = text => GLib.markup_escape_text(text, -1);

/** Code as Pango markup, each coloured piece (UTF-16 offsets, as JavaScript counts) in its colour. */
export function codeMarkup(text, marks) {
    let at = 0;
    let markup = '';
    for (const {from, to, token} of marks) {
        markup += `${markupOf(text.slice(at, from))}<span foreground="${CODE_COLOURS[token]}">${markupOf(text.slice(from, to))}</span>`;
        at = to;
    }
    return markup + markupOf(text.slice(at));
}

/** A file's two lines: its name, then its folder and, for a file still there, its size as GNOME writes it. */
export function fileLines({path, name, folder}) {
    let info;
    try {
        info = Gio.File.new_for_path(path).query_info('standard::type,standard::size', Gio.FileQueryInfoFlags.NONE, null);
    } catch (e) {
        if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) throw e;
        return [name, folder];
    }
    return info.get_file_type() === Gio.FileType.REGULAR ? [name, `${folder} · ${GLib.format_size(info.get_size())}`] : [name, folder];
}

/** The width and height a PNG's header gives, or null for anything else. */
export function pngSize(bytes) {
    const png = bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[12] === 0x49 && bytes[13] === 0x48;
    if (!png) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {width: view.getUint32(16), height: view.getUint32(20)};
}

/** The size an image is drawn at: its own, or the sheet's when it is larger or not known yet. */
export function shownSize(size) {
    return size ? Math.min(PREVIEW_IMAGE_SIZE, Math.max(size.width, size.height)) : PREVIEW_IMAGE_SIZE;
}
