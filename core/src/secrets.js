// SPDX-License-Identifier: MIT
// What must not be shown or kept long: keys and tokens, recognised by their published prefixes,
// personal numbers recognised by their check digits, and one-time codes. Never guessed at entropy.

const SECRET_PATTERNS = [
    /^sk-[A-Za-z0-9_-]{16,}$/,
    /^(sk|pk|rk)_(live|test)_[A-Za-z0-9]{16,}$/,
    /^whsec_[A-Za-z0-9+/=]{24,}$/,
    /^gh[pousr]_[A-Za-z0-9]{30,}$/,
    /^github_pat_[A-Za-z0-9_]{30,}$/,
    /^xox[abposr]-[A-Za-z0-9-]{10,}$/,
    /^xapp-\d-[A-Za-z0-9-]{20,}$/,
    /^https:\/\/hooks\.slack\.com\/(services|workflows|triggers)\/[A-Za-z0-9/_-]{20,}$/,
    /^(AKIA|ASIA)[0-9A-Z]{16}$/,
    /^AIza[0-9A-Za-z_-]{35}$/,
    /^GOCSPX-[A-Za-z0-9_-]{24,}$/,
    /^ya29\.[A-Za-z0-9_-]{30,}$/,
    /^gl(pat|ptt|rt|dt)-[A-Za-z0-9_-]{20,}$/,
    /^npm_[A-Za-z0-9]{36}$/,
    /^pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}$/,
    /^SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/,
    /^shp(at|ss|ca|pa)_[a-fA-F0-9]{32}$/,
    /^do[por]_v1_[a-f0-9]{64}$/,
    /^hf_[A-Za-z]{34}$/,
    /^lin_api_[A-Za-z0-9]{40}$/,
    /^\d{8,10}:[A-Za-z0-9_-]{35}$/,
    /^AGE-SECRET-KEY-1[0-9A-Z]{58}$/,
    /^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,
    // A link that carries a password (a database, a Git remote) or a two-factor secret.
    /^[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@[^\s/@]+/,
    /^otpauth:\/\/[th]otp\/\S*[?&]secret=/i,
];
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----/;
/** A setting of a .env file, a shell or a YAML file: its name, then its value, maybe quoted. */
const SETTING = /^(?:export\s+)?[A-Za-z_][A-Za-z0-9_.-]*\s*[=:]\s*(["']?)(\S+)\1$/;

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

/**
 * The numbers of the card networks: Visa, Mastercard, American Express, Discover, Diners, JCB,
 * UnionPay. Other numbers that pass the Luhn check (an IMEI, a SIRET) are not cards.
 */
const CARD_NETWORKS = /^(4\d{12}(\d{3}){0,2}|(5[1-5]\d\d|222[1-9]|22[3-9]\d|2[3-6]\d\d|27[01]\d|2720)\d{12}|3[47]\d{13}|(6011|65\d\d|64[4-9]\d)\d{12,15}|3(0[0-5]|[689]\d)\d{11,16}|35(2[89]|[3-8]\d)\d{12,15}|62\d{14,17})$/;

/** A payment card number: a card network's number that passes the Luhn check. */
function isCard(digits) {
    if (!CARD_NETWORKS.test(digits))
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

/** A key or a token alone, as its service publishes it. */
const isKey = token => token !== undefined && SECRET_PATTERNS.some(p => p.test(token));

function looksPersonal(token) {
    const compact = token.replace(/[\s.-]/g, '');
    return isIban(compact.toUpperCase()) || isCard(compact) || isNir(compact);
}

/**
 * Keys, tokens, private keys, passwords in links, IBAN, card and social security numbers. A key
 * counts alone or as the value of a setting (.env, shell, YAML) on any line of the copy.
 */
export function looksSecret(text) {
    if (typeof text !== 'string')
        return false;
    if (PRIVATE_KEY.test(text))
        return true;
    const token = text.trim();
    return isKey(token) || looksPersonal(token) ||
        (/[=:]/.test(token) && token.split('\n').some(line => isKey(SETTING.exec(line.trim())?.[2])));
}

/** A text message is at most this long: a longer text holding a code is not the message that sent it. */
const MESSAGE_LENGTH = 200;
// What only a one-time code's message says: "code" alone is a door or wifi code a person keeps, and a
// copy taken for a one-time code is forgotten two minutes later.
const CODE_WORDS = /\b(?:verification|validation|otp|one-time|passcode|2fa|authentication|authentification|security code|code de securite|login code|code de connexion|log in|sign in|se connecter|don't share|do not share|ne le partagez|ne partagez)\b/;
const NOT_A_CODE_WORDS = /\b(?:postal|zip|wifi|wi-fi|porte|door)\b/;

/**
 * A one-time code: six digits on their own, possibly cut in two by a space or a dash; or the text
 * message that brings one, short, saying it is a code, with a single number of four to eight digits
 * in it. Shorter numbers (a PIN, a year, a postal code) and texts with several numbers are left alone.
 */
export function looksOneTime(text) {
    if (typeof text !== 'string')
        return false;
    const trimmed = text.trim();
    if (/^\d{3}[ -]?\d{3}$/.test(trimmed))
        return true;
    if (trimmed.length > MESSAGE_LENGTH)
        return false;
    const words = trimmed.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'");
    if (!CODE_WORDS.test(words) || NOT_A_CODE_WORDS.test(words))
        return false;
    const numbers = trimmed.match(/\d+(?:[ -]\d+)*/g) ?? [];
    return numbers.length === 1 && /^\d{4,8}$/.test(numbers[0].replace(/[ -]/g, ''));
}

/** What the list shows instead of a secret: its first four characters. */
export function maskSecret(text) {
    return `${text.trim().slice(0, 4)}••••••••`;
}
