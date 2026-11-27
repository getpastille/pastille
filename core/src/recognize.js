// SPDX-License-Identifier: GPL-2.0-or-later
// What an item is at a glance, so it can be recognised instead of read.

const HEX_COLOUR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC_COLOUR = /^(?:rgb|hsl)a?\(\s*[\d.%\s,/-]+\)$/i;

const basename = path => path.split('/').filter(Boolean).pop() ?? path;

/** @returns {{swatch?: string, domain?: string, fileNames?: string[], email?: string}} */
export function recognize(item) {
    const text = (item.text ?? '').trim();
    if (item.kind === 'file' && item.files?.length)
        return {fileNames: item.files.map(basename)};
    if (HEX_COLOUR.test(text) || FUNC_COLOUR.test(text))
        return {swatch: text};
    if (item.kind === 'link') {
        if (/^mailto:/i.test(text))
            return {email: text.slice(7).split('?')[0]};
        try {
            return {domain: new URL(text).hostname.replace(/^www\./, '')};
        } catch {
            return {};
        }
    }
    return {};
}
