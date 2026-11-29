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

function haystack(item) {
    const uris = (item.uris ?? []).map(u => {
        try {
            return decodeURIComponent(u);
        } catch {
            return u;
        }
    });
    const text = normalize([item.title ?? '', item.text ?? '', item.ocrText ?? '', ...uris, item.kind].join('\n'));
    return {text, tokens: [...new Set(text.split(/[^\p{L}\p{N}]+/u).filter(Boolean))]};
}

/** 0 = exact, 1 = approché, -1 = absent */
function matchWord(word, hay) {
    if (hay.text.includes(word))
        return 0;
    if (word.length < FUZZY_MIN_LENGTH)
        return -1;
    const near = hay.tokens.some(t => Math.abs(t.length - word.length) <= 1 && editDistance(word, t) <= 1);
    return near ? 1 : -1;
}

/**
 * @param {Array<object>} items éléments dans l'ordre d'affichage
 * @param {string} query
 * @param {string} [kind] filtre de type ('all' ou absent = tous)
 * @returns {Array<object>}
 */
export function search(items, query, kind) {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const exact = [];
    const fuzzy = [];
    for (const item of items) {
        if (kind && kind !== 'all' && item.kind !== kind)
            continue;
        if (words.length === 0) {
            exact.push(item);
            continue;
        }
        const hay = haystack(item);
        const scores = words.map(w => matchWord(w, hay));
        if (scores.includes(-1))
            continue;
        (scores.includes(1) ? fuzzy : exact).push(item);
    }
    return [...exact, ...fuzzy];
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
    return items.map((item, i) => ({item, i, score: useScore(item, now)}))
        .sort((a, b) => b.score - a.score || a.i - b.i)
        .map(e => e.item);
}
