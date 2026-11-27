// SPDX-License-Identifier: GPL-2.0-or-later
// Keys and tokens: recognised by their published prefixes, never by guessing at entropy.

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

export function looksSecret(text) {
    if (typeof text !== 'string')
        return false;
    if (PRIVATE_KEY.test(text))
        return true;
    const token = text.trim();
    return SECRET_PATTERNS.some(p => p.test(token));
}

/** What the list shows instead of a secret: its first four characters. */
export function maskSecret(text) {
    return `${text.trim().slice(0, 4)}••••••••`;
}
