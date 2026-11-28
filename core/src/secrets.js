// SPDX-License-Identifier: MIT
// What must not be shown or kept long: keys and tokens, recognised by their published prefixes,
// personal numbers recognised by their check digits, and one-time codes. Never guessed at entropy.

const SECRET_PATTERNS = [
    /^sk-[A-Za-z0-9_-]{16,}$/,
    /^(sk|pk|rk)_(live|test)_[A-Za-z0-9]{16,}$/,
    /^gh[pousr]_[A-Za-z0-9]{30,}$/,
    /^github_pat_[A-Za-z0-9_]{30,}$/,
    /^xox[abposr]-[A-Za-z0-9-]{10,}$/,
    /^AKIA[0-9A-Z]{16}$/,
    /^AIza[0-9A-Za-z_-]{35}$/,
    /^glpat-[A-Za-z0-9_-]{20,}$/,
    /^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,
];
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;

/** ISO 13616: the IBAN, its first four characters moved to the end, is 1 modulo 97. */
function isIban(compact) {
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact))
        return false;
    const digits = (compact.slice(4) + compact.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
    let rest = 0;
    for (const d of digits)
        rest = (rest * 10 + Number(d)) % 97;
    return rest === 1;
}

/** A payment card number: 13 to 19 digits that pass the Luhn check. */
function isCard(digits) {
    if (!/^\d{13,19}$/.test(digits))
        return false;
    let sum = 0;
    [...digits].reverse().forEach((ch, i) => {
        const d = Number(ch) * (i % 2 ? 2 : 1);
        sum += d > 9 ? d - 9 : d;
    });
    return sum % 10 === 0;
}

/** A French social security number (NIR): 13 digits and a key equal to 97 − (number mod 97). */
function isNir(digits) {
    const m = /^([12]\d{12})(\d{2})$/.exec(digits);
    if (!m)
        return false;
    let rest = 0;
    for (const d of m[1])
        rest = (rest * 10 + Number(d)) % 97;
    return 97 - rest === Number(m[2]);
}

function looksPersonal(token) {
    const compact = token.replace(/[\s.-]/g, '');
    return isIban(compact.toUpperCase()) || isCard(compact) || isNir(compact);
}

/** Keys, tokens, private keys, IBAN, card and social security numbers. */
export function looksSecret(text) {
    if (typeof text !== 'string')
        return false;
    if (PRIVATE_KEY.test(text))
        return true;
    const token = text.trim();
    return SECRET_PATTERNS.some(p => p.test(token)) || looksPersonal(token);
}

/**
 * A one-time code on its own: six digits, possibly cut in two by a space or a dash. Shorter
 * numbers (a PIN, a year, a postal code) and longer ones are left alone.
 */
export function looksOneTime(text) {
    if (typeof text !== 'string')
        return false;
    return /^\d{3}[ -]?\d{3}$/.test(text.trim());
}

/** What the list shows instead of a secret: its first four characters. */
export function maskSecret(text) {
    return `${text.trim().slice(0, 4)}••••••••`;
}
