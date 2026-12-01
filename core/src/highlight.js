// SPDX-License-Identifier: MIT
// The colours of a piece of code in the preview: keywords, strings, numbers and comments, read the
// same way whatever the language. No grammar: a copy is a fragment, often cut mid-statement.

/** How much of a copy is coloured: past it, the text stays plain and costs nothing. */
export const HIGHLIGHT_LIMIT = 20_000;

const KEYWORDS = new Set(('as async await break case catch class const continue def default del do elif else enum ' +
    'export extends false finally fn for from func function if impl import in interface lambda let match mod mut new ' +
    'nil none null package pass private protected pub public raise return self static struct super switch this throw ' +
    'true try type use var void while with yield None True False ' +
    'SELECT FROM WHERE INSERT INTO UPDATE DELETE CREATE TABLE AND OR NOT NULL JOIN LEFT ON AS ORDER BY GROUP LIMIT ' +
    'VALUES SET HAVING DISTINCT').split(' '));

// One alternative per colour, tried left to right at each position: a comment or a string swallows
// the keywords inside it. A `#` starts a comment only before a space (Python, shell), never in a colour.
const TOKEN = new RegExp([
    String.raw`(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|#(?=[\s!]|$)[^\n]*)`,
    String.raw`("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|\x60(?:[^\x60\\]|\\.)*\x60?)`,
    String.raw`\b(0x[\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b`,
    String.raw`\b([A-Za-z_]\w*)\b`,
].join('|'), 'g');

/**
 * The coloured pieces of `code`, in order, as UTF-16 offsets (what JavaScript, AppKit and Pango
 * markup built from JavaScript strings all count in).
 * @param {string} code
 * @returns {Array<{from: number, to: number, token: 'comment' | 'string' | 'number' | 'keyword'}>}
 */
export function highlight(code) {
    const marks = [];
    for (const m of code.slice(0, HIGHLIGHT_LIMIT).matchAll(TOKEN)) {
        const [all, comment, string, number, word] = m;
        const token = comment ? 'comment' : string ? 'string' : number ? 'number' : KEYWORDS.has(word) ? 'keyword' : null;
        if (token) marks.push({from: m.index, to: m.index + all.length, token});
    }
    return marks;
}
