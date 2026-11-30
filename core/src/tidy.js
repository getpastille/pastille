// SPDX-License-Identifier: MIT
// What Pastille fixes on the way out: tracking in links, hard-wrapped PDF text, hidden characters,
// the courtesies and the Markdown of an AI answer.

import {stripHidden} from './shield.js';
import {fromAI, tidyAiAnswer} from './aitidy.js';

/** Apps whose copied text arrives cut into lines. */
export const PDF_READERS = [
    'com.apple.Preview', 'com.adobe.Acrobat.Pro', 'com.adobe.Reader', 'net.sourceforge.skim-app.skim',
    'com.readdle.PDFExpert-Mac', 'com.smileonmymac.PDFpenPro', 'com.apple.iBooksX',
];

const TRACKING = /^(utm_[a-z_]+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|yclid|igshid|mc_cid|mc_eid|_hsenc|_hsmi|mkt_tok|oly_anon_id|oly_enc_id|vero_id|ref_src)$/i;

/** The same link without its tracking parameters; any other text is returned as it is. */
export function cleanUrl(text) {
    const trimmed = text.trim();
    if (!/^https?:\/\/\S+$/i.test(trimmed))
        return text;
    let url;
    try {
        url = new URL(trimmed);
    } catch {
        return text;
    }
    const tracked = [...url.searchParams.keys()].filter(k => TRACKING.test(k));
    if (!tracked.length)
        return text;
    for (const k of tracked) url.searchParams.delete(k);
    if (![...url.searchParams.keys()].length)
        url.search = '';
    return url.toString();
}

const LIST_LINE = /^\s*([-*•–]|\d+[.)])\s/;

function joinParagraph(paragraph) {
    const lines = paragraph.split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length < 2 || lines.some(l => LIST_LINE.test(l)))
        return paragraph;
    return lines.reduce((out, line) => {
        if (/[A-Za-zÀ-ÿ]-$/.test(out) && /^[a-zà-ÿ]/.test(line))
            return out.slice(0, -1) + line;
        return `${out} ${line}`;
    });
}

/** Joins the lines of each paragraph and the words a line break cut in two; blank lines and lists stay. */
export function rejoinLines(text) {
    return text.split(/\n[ \t]*\n/).map(joinParagraph).join('\n\n');
}

/**
 * What goes on the clipboard for an item.
 * @param {object} item
 * @param {{original?: boolean, cleanLinks?: boolean, rejoinPdf?: boolean, tidyAi?: boolean, target?: string}} options
 *   `original`: the text exactly as copied, without formatting or fixes.
 *   `target`: the bundle identifier of the app the paste goes to, when known.
 */
export function prepareForPaste(item, {original = false, cleanLinks = true, rejoinPdf = true, tidyAi = true, target} = {}) {
    const out = {text: item.text ?? ''};
    if (item.kind === 'image' && item.imagePath)
        out.imagePath = item.imagePath;
    if (original)
        return out;
    out.text = stripHidden(out.text);
    if (item.kind === 'link' && cleanLinks)
        out.text = cleanUrl(out.text);
    if (item.kind === 'text' && rejoinPdf && PDF_READERS.includes(item.app?.bundle))
        out.text = rejoinLines(out.text);
    const answer = tidyAi && (item.kind === 'text' || item.kind === 'code') && fromAI(item)
        ? tidyAiAnswer({text: out.text, html: item.html}, target) : null;
    const reshaped = answer !== null && (answer.text !== out.text || answer.html !== item.html);
    if (reshaped) {
        out.text = answer.text;
        if (answer.html)
            out.html = stripHidden(answer.html);
    } else {
        if (item.html)
            out.html = stripHidden(item.html);
        if (item.rtf)
            out.rtf = item.rtf;
    }
    if (item.files?.length)
        out.files = item.files;
    return out;
}

/**
 * Several copies as one paste: files together as files, otherwise each text tidied and joined.
 * Images carry no text and are left out of a joined paste.
 * @param {object[]} items in the order they are shown
 * @param {string} separator
 * @param {{cleanLinks?: boolean, rejoinPdf?: boolean, tidyAi?: boolean, target?: string}} [options]
 */
export function joinForPaste(items, separator, options = {}) {
    if (items.length && items.every(i => i.kind === 'file' && i.files?.length))
        return {text: items.map(i => i.text).join(separator), files: items.flatMap(i => i.files)};
    const text = items.filter(i => i.kind !== 'image')
        .map(i => prepareForPaste(i, options).text.replace(/\s+$/, ''))
        .filter(Boolean)
        .join(separator);
    return {text};
}
