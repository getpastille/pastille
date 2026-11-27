// SPDX-License-Identifier: GPL-2.0-or-later
// What Pastille fixes on the way out: tracking in links, hard-wrapped PDF text.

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
    tracked.forEach(k => url.searchParams.delete(k));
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

/** Text read on screen arrives cut into lines, like text copied from a PDF. */
const cutIntoLines = item => item.capture || PDF_READERS.includes(item.app?.bundle);

/**
 * What goes on the clipboard for an item.
 * @param {object} item
 * @param {{original?: boolean, cleanLinks?: boolean, rejoinPdf?: boolean, asImage?: boolean, asText?: boolean}} options
 *   `original`: the text exactly as copied, without formatting or fixes.
 *   `asImage`: the image a capture was read from, instead of its text.
 *   `asText`: the text read in an image, instead of the image.
 */
export function prepareForPaste(item, {original = false, cleanLinks = true, rejoinPdf = true, asImage = false, asText = false} = {}) {
    if (asImage && item.imagePath)
        return {text: '', imagePath: item.imagePath};
    if (asText && item.kind === 'image' && item.ocrText)
        return {text: item.ocrText};
    const out = {text: item.text ?? ''};
    if (item.kind === 'image' && item.imagePath)
        out.imagePath = item.imagePath;
    if (original)
        return out;
    if (item.kind === 'link' && cleanLinks)
        out.text = cleanUrl(out.text);
    if (item.kind === 'text' && rejoinPdf && cutIntoLines(item))
        out.text = rejoinLines(out.text);
    if (item.html)
        out.html = item.html;
    if (item.rtf)
        out.rtf = item.rtf;
    if (item.files?.length)
        out.files = item.files;
    return out;
}
