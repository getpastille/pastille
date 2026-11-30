// Recherche locale : tous les mots doivent apparaître (texte, OCR, URI, type).
// Tolère une faute de frappe par mot (mots de 5 lettres et plus) ; les résultats
// exacts passent avant les résultats approchés, l'ordre d'origine est conservé sinon.

const FUZZY_MIN_LENGTH = 5;

/**
 * @param {string} s
 * @returns {string}
 */
export function normalize(s) {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Distance d'édition avec transposition de lettres voisines (optimal string alignment).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function editDistance(a, b) {
    const d = Array.from({length: a.length + 1}, (_, i) =>
        Array.from({length: b.length + 1}, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
    }
    return d[a.length][b.length];
}

// What a copy is searched in: its text, the text read in it, its files and its kind, without accents
// nor capitals. Computed once per copy (a copy never changes: an edit makes a new one), not at each key.
let haystacks = new WeakMap();
// Every distinct word of the copies, long enough to be one typo away from a typed word: far smaller
// than their text (Heaps' law), so a typo is looked up once in it. Built when a typo can first
// matter, then as copies arrive; a word of a copy deleted since may stay, and then finds nothing.
const vocabulary = new Set();
let inVocabulary = new WeakSet();
const WORD_BREAK = /[^\p{L}\p{N}]+/u;

function addToVocabulary(items) {
    for (const item of items) {
        if (inVocabulary.has(item)) continue;
        inVocabulary.add(item);
        for (const token of haystackOf(item).split(WORD_BREAK)) if (token.length >= FUZZY_MIN_LENGTH - 1) vocabulary.add(token);
    }
}

function haystackOf(item) {
    let text = haystacks.get(item);
    if (text === undefined) {
        const uris = (item.uris ?? []).map(u => {
            try {
                return decodeURIComponent(u);
            } catch {
                return u;
            }
        });
        text = normalize([item.text ?? '', item.ocrText ?? '', ...uris, item.kind].join('\n'));
        haystacks.set(item, text);
    }
    return text;
}

/** Lets the copies' search texts go, for a palette that stays closed: they come back at the next search. */
export function forgetSearchTexts() {
    haystacks = new WeakMap();
    vocabulary.clear();
    inVocabulary = new WeakSet();
    nearWords.clear();
    last = null;
}

const escapeRegExp = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const LETTER = '[\\p{L}\\p{N}]';

/**
 * Every word one typo away from `word` (one letter changed, added, removed, or two neighbours
 * swapped), as one pattern matched against a whole word: the same as an edit distance of 1.
 */
function nearWordPattern(word) {
    const chars = [...word];
    const variants = new Set();
    for (let i = 0; i <= chars.length; i++) {
        const before = escapeRegExp(chars.slice(0, i).join(''));
        variants.add(`${before}${LETTER}${escapeRegExp(chars.slice(i).join(''))}`);
        if (i < chars.length) {
            const after = escapeRegExp(chars.slice(i + 1).join(''));
            variants.add(`${before}${LETTER}${after}`);
            variants.add(`${before}${after}`);
            if (i + 1 < chars.length) variants.add(`${before}${escapeRegExp(chars[i + 1] + chars[i])}${escapeRegExp(chars.slice(i + 2).join(''))}`);
        }
    }
    return new RegExp(`^(?:${[...variants].join('|')})$`, 'u');
}

// For each word typed, the words of the vocabulary one typo away, found once by going through the
// vocabulary rather than through every copy; looked up again only when the vocabulary has grown.
const nearWords = new Map();

function nearWordsOf(word) {
    const known = nearWords.get(word);
    if (known && known.size === vocabulary.size) return known.words;
    if (nearWords.size > 64) nearWords.clear();
    const pattern = nearWordPattern(word);
    const words = [];
    for (const token of vocabulary)
        if (Math.abs(token.length - word.length) <= 1 && token !== word && pattern.test(token)) words.push(token);
    nearWords.set(word, {size: vocabulary.size, words});
    return words;
}

const isLetter = c => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Whether `text` holds `word` as a whole word, not inside a longer one. */
function holdsWord(text, word) {
    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
        const before = at > 0 ? String.fromCodePoint(text.codePointAt(at - 1)) : undefined;
        if (!isLetter(text[at - 1]) && !isLetter(before) && !isLetter(text[at + word.length])) return true;
    }
    return false;
}

/** 0 = exact, 1 = approché, -1 = absent */
function matchWord(word, text) {
    if (text.includes(word))
        return 0;
    if (word.length < FUZZY_MIN_LENGTH)
        return -1;
    return nearWordsOf(word).some(near => holdsWord(text, near)) ? 1 : -1;
}

let last = null;

/**
 * @param {Array<object>} items éléments dans l'ordre d'affichage
 * @param {string} query
 * @param {string} [kind] filtre de type ('all' ou absent = tous)
 * @returns {Array<object>}
 */
export function search(items, query, kind) {
    if (last && last.items === items && last.query === query && last.kind === kind) return last.found;
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (words.some(word => word.length >= FUZZY_MIN_LENGTH))
        addToVocabulary(kind && kind !== 'all' ? items.filter(item => item.kind === kind) : items);
    const exact = [];
    const fuzzy = [];
    for (const item of items) {
        if (kind && kind !== 'all' && item.kind !== kind)
            continue;
        if (words.length === 0) {
            exact.push(item);
            continue;
        }
        const text = haystackOf(item);
        let near = false;
        let found = true;
        for (const word of words) {
            const score = matchWord(word, text);
            if (score < 0) {
                found = false;
                break;
            }
            if (score === 1) near = true;
        }
        if (found) (near ? fuzzy : exact).push(item);
    }
    const result = fuzzy.length ? [...exact, ...fuzzy] : exact;
    last = {items, query, kind, found: result};
    return result;
}

const DAY_MS = 86_400_000;

/**
 * Groupe d'affichage d'une date.
 * @param {number} ts
 * @param {number} [now]
 * @returns {'Aujourd’hui'|'Hier'|'Plus ancien'}
 */
/** Jour d'un élément, comme clé neutre : 'today', 'yesterday' ou 'older'. */
export function dayKey(ts, now = Date.now()) {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const start = today.getTime();
    if (ts >= start)
        return 'today';
    if (ts >= start - DAY_MS)
        return 'yesterday';
    return 'older';
}

const DAY_LABELS = {today: 'Aujourd’hui', yesterday: 'Hier', older: 'Plus ancien'};

export function dayBucket(ts, now = Date.now()) {
    return DAY_LABELS[dayKey(ts, now)];
}

const HALF_WEEK_DAYS = 7;

/** How useful a copy is now: how often it was pasted, faded by how long ago it was last touched. */
function useScore(item, now) {
    const touched = Math.max(item.createdAt ?? 0, item.usedAt ?? 0);
    const ageDays = Math.max(0, now - touched) / DAY_MS;
    return (1 + (item.uses ?? 0)) / (1 + ageDays / HALF_WEEK_DAYS);
}

/**
 * Orders by use and recency (frecency); equal scores keep their order.
 * @template {{createdAt: number, uses?: number, usedAt?: number}} T
 * @param {T[]} items
 * @param {number} [now]
 * @returns {T[]}
 */
export function rankByUse(items, now = Date.now()) {
    const scores = new Float64Array(items.length);
    let sorted = true;
    for (let i = 0; i < items.length; i++) {
        scores[i] = useScore(items[i], now);
        if (i > 0 && scores[i] > scores[i - 1]) sorted = false;
    }
    // A history is newest first: unless copies were pasted again, it is already in order.
    if (sorted) return items;
    const order = Array.from(items.keys()).sort((a, b) => scores[b] - scores[a] || a - b);
    return order.map(i => items[i]);
}
