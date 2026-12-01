import {test} from 'node:test';
import assert from 'node:assert/strict';

import {editDistance, forgetSearchTexts, normalize, prepareSearch, rankByUse, search} from '../src/search.js';

// The search before it was made fast, kept as the reference: the fast search must find exactly
// the same copies, in the same order, for every query.
function referenceSearch(items, query, kind) {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const exact = [];
    const fuzzy = [];
    for (const item of items) {
        if (kind && kind !== 'all' && item.kind !== kind) continue;
        if (words.length === 0) {
            exact.push(item);
            continue;
        }
        const uris = (item.uris ?? []).map(u => {
            try {
                return decodeURIComponent(u);
            } catch {
                return u;
            }
        });
        const places = [item, ...(item.origins ?? [])].flatMap(c => [c.app?.name, c.source?.title, c.source?.url]).filter(Boolean);
        const text = normalize([item.text ?? '', item.ocrText ?? '', ...uris, item.kind, ...places].join('\n'));
        const tokens = [...new Set(text.split(/[^\p{L}\p{N}]+/u).filter(Boolean))];
        const scores = words.map(w => {
            if (text.includes(w)) return 0;
            if (w.length < 5) return -1;
            return tokens.some(t => Math.abs(t.length - w.length) <= 1 && editDistance(w, t) <= 1) ? 1 : -1;
        });
        if (scores.includes(-1)) continue;
        (scores.includes(1) ? fuzzy : exact).push(item);
    }
    return [...exact, ...fuzzy];
}

const WORDS = ('c++plus sauve.garde a.b(c)* livr$ison invoice meeting train ticket adresse recette déployer branch review brouillon budget client projet ' +
    'vacances rapport contrat planning mot-de-passe commande livraison remboursement capture écran Café naïve Zoë ' +
    'serveur cluster sauvegarde restaurer requête table index colour couleur font police').split(' ');

function corpus(count) {
    let seed = 7;
    const next = () => {
        seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
        return seed / 2_147_483_648;
    };
    const pick = list => list[Math.floor(next() * list.length)];
    return Array.from({length: count}, (_, i) => {
        const words = Array.from({length: 3 + Math.floor(next() * 30)}, () => pick(WORDS)).join(next() > 0.8 ? '\n' : ' ');
        const kind = pick(['text', 'text', 'text', 'code', 'link', 'image', 'file']);
        return {
            id: `c${i}`, kind, text: kind === 'image' ? '' : `${words} ${i}`,
            ...(kind === 'image' ? {ocrText: `${pick(WORDS)} ${pick(WORDS)} image ${i}`} : {}),
            ...(kind === 'file' ? {uris: [`file:///Users/me/Documents/${pick(WORDS)}%20${i}.pdf`, 'file:///bad%E0%A4%A']} : {}),
            ...(next() > 0.7 ? {app: {name: pick(['Mail', 'Safari', 'Ghostty', 'Notes']), bundle: 'x'}} : {}),
            ...(next() > 0.7 ? {source: {title: `${pick(WORDS)} ${pick(WORDS)}`, url: `https://${pick(['sncf', 'meeting'])}.example/${i}`}} : {}),
            ...(next() > 0.9 ? {origins: [{copiedAt: 0, app: {name: 'Preview', bundle: 'y'}, source: {title: pick(WORDS)}}]} : {}),
        };
    });
}

/** Queries of every shape: exact, accented, upper case, one typo of every kind, several words, filters. */
function queries() {
    const typos = [];
    for (const w of ['meeting', 'invoice', 'restaurer', 'sauvegarde', 'livraison', 'remboursement', 'cluster']) {
        typos.push(w.slice(0, 2) + w.slice(3), `${w.slice(0, 3)}x${w.slice(4)}`, `${w.slice(0, 2)}${w[3]}${w[2]}${w.slice(4)}`,
            `${w.slice(0, 4)}z${w.slice(4)}`, w.toUpperCase(), `${w}s`, w.slice(0, 4));
    }
    return ['', ' ', 'm', 'me', 'mee', 'meet', 'meeti', 'Meeting', 'cafe', 'Café', 'naive', 'zoe', 'deployer', 'écran',
        'mot-de-passe', 'mot de passe', 'image', 'file', 'pdf', 'documents', '123', '9 1', 'xyzzy', 'quokka', 'invoce mettng',
        'restaurer requete', 'b r', 'cluster serveur index', '%20', 'bad', 'a.b(c)*', 'c++plus', 'r[e]staurer', 'mee?ting',
        'sauve.garde', 'livr$ison', 'sauve.grade', 'c++plsu', 'a.b(c)x', 'livr$isn', 'mail', 'ghosty', 'sncf', 'https',
        'preview meeting', ...typos];
}

test('the fast search finds exactly what the reference search finds, in the same order', () => {
    const items = corpus(600);
    for (const query of queries()) {
        for (const kind of [undefined, 'all', 'text', 'image']) {
            const expected = referenceSearch(items, query, kind).map(i => i.id);
            assert.deepEqual(search(items, query, kind).map(i => i.id), expected, `query ${JSON.stringify(query)} kind ${kind}`);
        }
    }
});

test('an edited copy is searched with its new text, not a cached one', () => {
    const first = {id: 'a', kind: 'text', text: 'meeting notes'};
    assert.equal(search([first], 'meeting').length, 1);
    const edited = {...first, text: 'budget only'};
    assert.equal(search([edited], 'meeting').length, 0);
    assert.equal(search([edited], 'budget').length, 1);
});

test('the same search asked twice in a row returns the same result without searching again', () => {
    const items = corpus(50);
    const once = search(items, 'meeting');
    assert.equal(search(items, 'meeting'), once, 'the very same array');
    assert.notEqual(search([...items], 'meeting'), once, 'another history is searched again');
});


test('ranking by use gives the same order as sorting every copy by its score', () => {
    const DAY = 86_400_000;
    const now = Date.UTC(2026, 10, 30, 12);
    const score = item => (1 + (item.uses ?? 0)) / (1 + Math.max(0, now - Math.max(item.createdAt ?? 0, item.usedAt ?? 0)) / DAY / 7);
    const reference = items => items.map((item, i) => ({item, i, s: score(item)})).sort((a, b) => b.s - a.s || a.i - b.i).map(e => e.item);
    let seed = 3;
    const next = () => {
        seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
        return seed / 2_147_483_648;
    };
    for (let round = 0; round < 40; round++) {
        const items = Array.from({length: 1 + Math.floor(next() * 300)}, (_, i) => ({
            id: `r${round}-${i}`,
            createdAt: round % 3 === 0 ? now - i * 60_000 : now - Math.floor(next() * 40) * DAY,
            ...(next() > 0.8 ? {uses: Math.floor(next() * 6), usedAt: now - Math.floor(next() * 10) * DAY} : {}),
        }));
        assert.deepEqual(rankByUse(items, now).map(i => i.id), reference(items).map(i => i.id), `round ${round}`);
    }
});

test('preparing the search a slice at a time changes no result, and stops after each slice', () => {
    forgetSearchTexts();
    const items = corpus(3000);
    const step = prepareSearch(items);
    let slices = 0;
    while (step(0)) slices++;
    assert.ok(slices > 10, `${slices} slices: a slice of 0 ms stops after one batch`);
    for (const query of queries())
        assert.deepEqual(search(items, query).map(i => i.id), referenceSearch(items, query).map(i => i.id), `query ${JSON.stringify(query)}`);
});
