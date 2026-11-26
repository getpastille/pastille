// Logique pure (sans gi://) : testable sous node et importable par GJS.

const LINK_RE = /^(?:(?:https?|ftp|ssh):\/\/|www\.|mailto:)\S+$/i;

const CODE_HINTS = [
    /[{};]\s*$/m,
    /=>|===|!==|::|->|<\/\w+>|^\s*#include\b/m,
    /^\s*(?:function|const|let|var|def|class|import|export|return|public|private|fn|func|package|SELECT|INSERT|UPDATE|DELETE|CREATE)\b/im,
    /^\s*(?:if|for|while)\s*\(.*\)\s*\{?\s*$/m,
    /^( {2,}|\t)\S/m,
    /\b\w+\([^()]*\)\s*[{:]/,
];

/**
 * Déduit le type d'un élément du presse-papier.
 * @param {{text?: string, uris?: string[], image?: boolean}} input
 * @returns {'text'|'link'|'code'|'image'|'file'}
 */
export function classify(input) {
    if (input.image)
        return 'image';
    if (input.uris && input.uris.length > 0)
        return 'file';
    const text = (input.text ?? '').trim();
    if (LINK_RE.test(text))
        return 'link';
    const score = CODE_HINTS.reduce((n, re) => n + (re.test(text) ? 1 : 0), 0);
    return score >= 2 ? 'code' : 'text';
}

/**
 * Lit une liste d'URI (text/uri-list ou x-special/gnome-copied-files).
 * @param {string} raw
 * @returns {string[]}
 */
export function parseUriList(raw) {
    return raw.split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => l && !l.startsWith('#') && l !== 'copy' && l !== 'cut');
}
