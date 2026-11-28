// SPDX-License-Identifier: MIT
// What an image copy is called in the list: the text read in it, rather than just "Image".

const MAX_TITLE = 60;
const MEANINGFUL = /[\p{L}\p{N}]/u;

/** The first line of the image's text that holds a letter or a digit, shortened; null when none. */
export function imageTitle(ocrText: string | undefined): string | null {
    const line = (ocrText ?? '').split('\n')
        .map(l => l.replace(/\s+/g, ' ').trim())
        .find(l => MEANINGFUL.test(l));
    if (!line)
        return null;
    return line.length > MAX_TITLE ? `${line.slice(0, MAX_TITLE - 1)}…` : line;
}
