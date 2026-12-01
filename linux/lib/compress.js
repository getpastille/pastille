// SPDX-License-Identifier: MIT
// The history is compressed before it is sealed: text shrinks several times, sealed bytes never.
// zlib through GIO (the Mac app uses LZFSE, which GLib lacks; each machine only reads its own
// history, sealed with its own key). A history saved before compression is its JSON as is, and
// starts with "{"; a zlib stream starts with 0x78, never with "{".

import Gio from 'gi://Gio';

const OPEN_BRACE = 0x7b;

/**
 * @param {Gio.Converter} converter
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
function convert(converter, bytes) {
    const sink = Gio.MemoryOutputStream.new_resizable();
    const stream = new Gio.ConverterOutputStream({base_stream: sink, converter});
    stream.write_all(bytes, null);
    stream.close(null);
    return sink.steal_as_bytes().toArray();
}

/** @param {Uint8Array} json */
export const compress = json => convert(new Gio.ZlibCompressor({format: Gio.ZlibCompressorFormat.ZLIB, level: 9}), json);

/** @param {Uint8Array} data  compressed, or a history saved before compression */
export function expand(data) {
    if (data.length === 0 || data[0] === OPEN_BRACE) return data;
    return convert(new Gio.ZlibDecompressor({format: Gio.ZlibCompressorFormat.ZLIB}), data);
}
