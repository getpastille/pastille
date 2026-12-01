// SPDX-License-Identifier: MIT
// The same image in fewer bytes: an image whose every pixel is opaque (a screenshot, most often) is
// written without its alpha channel, a quarter of its samples that say nothing. Not one pixel
// changes; an image with any transparency, or any other PNG than 8-bit RGBA, is kept as it is.
// It all runs in slices of a few milliseconds (encoding on a GdkPixbuf thread), so the shell keeps
// drawing while a screenshot is compacted.

import GdkPixbuf from 'gi://GdkPixbuf';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RGBA = 6;
/** Lets the shell draw a frame between two slices of work: a screen at 2× is 5 million pixels. */
const SLICE_US = 4000;
/** PNG bytes fed to the decoder at a time; a slice ends once SLICE_US has passed. */
const CHUNK = 16 * 1024;

const nextIdle = () => new Promise(resolve => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));

/** 8-bit RGBA, read from the IHDR chunk: the only PNG that may lose a channel without losing a bit. */
function is8BitRgba(png) {
    return png.length > 26 && SIGNATURE.every((b, i) => png[i] === b) && png[24] === 8 && png[25] === RGBA;
}

/** Writes `pixbuf` as PNG into `stream`, on a worker thread (its finish function is static: no _promisify). */
function savePng(pixbuf, stream, keys, values) {
    return new Promise((resolve, reject) => {
        pixbuf.save_to_streamv_async(stream, 'png', keys, values, null, (_, result) => {
            try {
                resolve(GdkPixbuf.Pixbuf.save_to_stream_finish(result));
            } catch (e) {
                reject(e);
            }
        });
    });
}

/** Decodes `png` a chunk at a time (GdkPixbuf decodes a stream on the calling thread, not its own). */
async function decode(png) {
    const loader = GdkPixbuf.PixbufLoader.new_with_type('png');
    try {
        let sliceStart = GLib.get_monotonic_time();
        for (let at = 0; at < png.length; at += CHUNK) {
            loader.write_bytes(new GLib.Bytes(png.subarray(at, at + CHUNK)));
            if (GLib.get_monotonic_time() - sliceStart > SLICE_US) {
                await nextIdle();
                sliceStart = GLib.get_monotonic_time();
            }
        }
    } finally {
        loader.close();
    }
    return loader.get_pixbuf();
}

/**
 * The pixels without their alpha, or null when any pixel is not fully opaque: one pass does both,
 * in slices of a few milliseconds; the two copies GJS makes (out of and into GLib's memory) are
 * slices of their own.
 * @param {GdkPixbuf.Pixbuf} pixbuf  8-bit RGBA
 * @returns {Promise<GdkPixbuf.Pixbuf|null>}
 */
async function withoutAlpha(pixbuf) {
    const data = pixbuf.read_pixel_bytes().toArray();
    await nextIdle();
    const [width, height, stride] = [pixbuf.get_width(), pixbuf.get_height(), pixbuf.get_rowstride()];
    const rgb = new Uint8Array(width * height * 3);
    let to = 0;
    let sliceStart = GLib.get_monotonic_time();
    for (let y = 0; y < height; y++) {
        const end = y * stride + width * 4;
        for (let at = y * stride; at < end; at += 4) {
            if (data[at + 3] !== 255) return null;
            rgb[to++] = data[at];
            rgb[to++] = data[at + 1];
            rgb[to++] = data[at + 2];
        }
        if (GLib.get_monotonic_time() - sliceStart > SLICE_US) {
            await nextIdle();
            sliceStart = GLib.get_monotonic_time();
        }
    }
    // Copying the pixels into GLib's memory is a slice of its own (about 12 ms at 2×).
    await nextIdle();
    return GdkPixbuf.Pixbuf.new_from_bytes(new GLib.Bytes(rgb), GdkPixbuf.Colorspace.RGB, false, 8, width, height, width * 3);
}

/**
 * @param {Uint8Array} png
 * @returns {Promise<Uint8Array>} the image without its alpha channel when that is smaller, else `png` itself
 */
export async function compactPng(png) {
    if (!is8BitRgba(png)) return png;
    try {
        const source = await decode(png);
        const opaque = source.get_has_alpha() && source.get_bits_per_sample() === 8 ? await withoutAlpha(source) : null;
        if (!opaque) return png;
        // The colour profile goes along, so the colours mean the same.
        const profile = source.get_option('icc-profile');
        const sink = Gio.MemoryOutputStream.new_resizable();
        await savePng(opaque, sink, profile ? ['icc-profile'] : [], profile ? [profile] : []);
        sink.close(null);
        const out = sink.steal_as_bytes().toArray();
        return out.length < png.length ? out : png;
    } catch {
        // An image GdkPixbuf cannot read or write is kept exactly as it was copied.
        return png;
    }
}
