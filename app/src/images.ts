// SPDX-License-Identifier: MIT
// Which image a copy shows and whose text is read: its own, kept in the history, or the one image
// file copied as a file (a CleanShot capture, a Finder copy). Pure.

import type {Item} from './types';

/** The image files read and shown: what a capture tool or the Finder copies. */
const IMAGE_FILE = /\.(png|jpe?g|heic|heif|tiff?|gif|webp|bmp)$/i;

/** The one image file a copy holds; undefined for anything else. */
export function imageFileOf(item: Item): string | undefined {
    const file = item.kind === 'file' && item.files?.length === 1 ? item.files[0] : undefined;
    return file && IMAGE_FILE.test(file) ? file : undefined;
}

/** The image a copy shows: its own in the history, or the image file it is. */
export function shownImage(item: Item): string | undefined {
    return item.kind === 'image' && item.imagePath ? item.imagePath : imageFileOf(item);
}
