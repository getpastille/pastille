import {test} from 'node:test';
import assert from 'node:assert/strict';

import {cleanUrl, rejoinLines, prepareForPaste, PDF_READERS} from '../src/tidy.js';
import {looksSecret, maskSecret} from '../src/secrets.js';
import {recognize} from '../src/recognize.js';
import {groupBursts} from '../src/bursts.js';
import {prune} from '../src/retention.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

test('cleanUrl drops tracking parameters and keeps the rest', () => {
    assert.equal(cleanUrl('https://a.example/p?id=7&utm_source=x&utm_medium=y&fbclid=z#top'), 'https://a.example/p?id=7#top');
    assert.equal(cleanUrl('https://a.example/p?gclid=1'), 'https://a.example/p');
    assert.equal(cleanUrl('https://a.example/p?q=utm_source'), 'https://a.example/p?q=utm_source');
    assert.equal(cleanUrl('not a url'), 'not a url');
    assert.equal(cleanUrl('see https://a.example/p?utm_source=x'), 'see https://a.example/p?utm_source=x');
});

test('rejoinLines joins a hard-wrapped paragraph and its hyphenated words', () => {
    const text = 'The quick brown fox jumps over the lazy dog and keeps run-\nning across the field\nuntil night.';
    assert.equal(rejoinLines(text), 'The quick brown fox jumps over the lazy dog and keeps running across the field until night.');
});

test('rejoinLines keeps paragraphs, lists and single lines', () => {
    assert.equal(rejoinLines('First paragraph\ngoes on.\n\nSecond one.'), 'First paragraph goes on.\n\nSecond one.');
    assert.equal(rejoinLines('- milk\n- eggs\n- bread'), '- milk\n- eggs\n- bread');
    assert.equal(rejoinLines('one line'), 'one line');
    assert.equal(rejoinLines('well-known\nterm'), 'well-known term');
});

test('prepareForPaste: links cleaned, PDF text rejoined, rich text kept; original on request', () => {
    const link = {kind: 'link', text: 'https://a.example/?utm_source=x'};
    assert.deepEqual(prepareForPaste(link, {}), {text: 'https://a.example/'});
    assert.deepEqual(prepareForPaste(link, {cleanLinks: false}), {text: 'https://a.example/?utm_source=x'});
    assert.deepEqual(prepareForPaste(link, {original: true}), {text: 'https://a.example/?utm_source=x'});
    const pdf = {kind: 'text', text: 'a line that\ngoes on', app: {bundle: PDF_READERS[0]}};
    assert.equal(prepareForPaste(pdf, {}).text, 'a line that goes on');
    assert.equal(prepareForPaste({...pdf, app: {bundle: 'com.apple.Notes'}}, {}).text, 'a line that\ngoes on');
    assert.equal(prepareForPaste(pdf, {rejoinPdf: false}).text, 'a line that\ngoes on');
    const rich = {kind: 'text', text: 'Bold', html: '<b>Bold</b>', rtf: '{\\rtf1 Bold}'};
    assert.deepEqual(prepareForPaste(rich, {}), {text: 'Bold', html: '<b>Bold</b>', rtf: '{\\rtf1 Bold}'});
    assert.deepEqual(prepareForPaste(rich, {original: true}), {text: 'Bold'});
    const files = {kind: 'file', text: 'a.txt', files: ['/tmp/a.txt']};
    assert.deepEqual(prepareForPaste(files, {}), {text: 'a.txt', files: ['/tmp/a.txt']});
    const image = {kind: 'image', text: '', imagePath: '/x/i.png'};
    assert.deepEqual(prepareForPaste(image, {original: true}), {text: '', imagePath: '/x/i.png'});
});

test('looksSecret spots keys and tokens, not ordinary words', () => {
    for (const s of ['sk-live-4f9a8b7c6d5e4f3a2b1c0d9e', 'ghp_aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6', 'xoxb-1234567890-abcdefghij',
        'AKIAABCDEFGHIJKLMNOP', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlLXZhbHVl',
        '-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----', 'glpat-abcdefghij0123456789'])
        assert.ok(looksSecret(s), s);
    for (const s of ['hello world', 'sk-', 'https://example.org/sk-live', 'a sentence with sk-live-123 inside', 'skeleton-key-design'])
        assert.ok(!looksSecret(s), s);
    assert.equal(maskSecret('sk-live-4f9a8b7c6d5e'), 'sk-l••••••••');
});

test('recognize: colour swatch, link domain, file names, e-mail', () => {
    assert.deepEqual(recognize({kind: 'text', text: '#4F46E5'}), {swatch: '#4F46E5'});
    assert.deepEqual(recognize({kind: 'text', text: 'rgb(10, 20, 30)'}), {swatch: 'rgb(10, 20, 30)'});
    assert.deepEqual(recognize({kind: 'link', text: 'https://www.github.com/a/b'}), {domain: 'github.com'});
    assert.deepEqual(recognize({kind: 'file', text: '', files: ['/u/a/report.pdf', '/u/b.txt']}), {fileNames: ['report.pdf', 'b.txt']});
    assert.deepEqual(recognize({kind: 'link', text: 'mailto:ana@example.org'}), {email: 'ana@example.org'});
    assert.deepEqual(recognize({kind: 'text', text: 'plain words'}), {});
    assert.deepEqual(recognize({kind: 'text', text: '#notacolour'}), {});
});

test('groupBursts folds three or more close copies from one app', () => {
    const at = (id, t, bundle) => ({id, createdAt: t, app: bundle ? {bundle, name: bundle} : undefined});
    const items = [at('a', 100_000, 'mail'), at('b', 90_000, 's'), at('c', 60_000, 's'), at('d', 20_000, 's'), at('e', 10_000, 'x')];
    const out = groupBursts(items);
    assert.deepEqual(out.map(e => e.type), ['item', 'group', 'item']);
    assert.deepEqual(out[1].items.map(i => i.id), ['b', 'c', 'd']);
    assert.equal(out[1].id, 'b');
    const far = [at('a', 1_000_000, 's'), at('b', 500_000, 's'), at('c', 100_000, 's')];
    assert.deepEqual(groupBursts(far).map(e => e.type), ['item', 'item', 'item']);
    const unknown = [at('a', 3), at('b', 2), at('c', 1)];
    assert.deepEqual(groupBursts(unknown).map(e => e.type), ['item', 'item', 'item']);
});

test('prune drops items past the chosen age and secrets past an hour, never kept ones', () => {
    const now = 10 * DAY;
    const state = {boards: [], stack: [], items: [
        {id: 'new', text: 'x', createdAt: now - HOUR},
        {id: 'old', text: 'x', createdAt: now - 3 * DAY},
        {id: 'kept', text: 'x', createdAt: now - 9 * DAY, starred: true},
        {id: 'secret', text: 'sk-live-0123456789abcdef0123', createdAt: now - 2 * HOUR},
        {id: 'fresh-secret', text: 'sk-live-0123456789abcdef9999', createdAt: now - 10 * 60_000},
    ]};
    const ids = s => s.items.map(i => i.id);
    assert.deepEqual(ids(prune(state, {now, keepDays: 1, hideSecrets: true})), ['new', 'kept', 'fresh-secret']);
    assert.deepEqual(ids(prune(state, {now, keepDays: 0, hideSecrets: true})), ['new', 'old', 'kept', 'fresh-secret']);
    assert.deepEqual(ids(prune(state, {now, keepDays: 0, hideSecrets: false})), ['new', 'old', 'kept', 'secret', 'fresh-secret']);
    assert.equal(prune(state, {now: now + 0, keepDays: 30, hideSecrets: false}), state);
});

test('a capture keeps its text and its image: ↵ rejoins, ⌥↵ keeps the lines, the image on demand', () => {
    const capture = {
        id: 'c', kind: 'text', text: 'Le montant total\ns\'élève à 42 €.', hash: 'h', createdAt: 1,
        imagePath: '/data/images/h.png', capture: true, app: {name: 'Capture', bundle: 'io.github.perloudo.clipdeck.capture'},
    };
    assert.deepEqual(prepareForPaste(capture), {text: 'Le montant total s\'élève à 42 €.'});
    assert.deepEqual(prepareForPaste(capture, {rejoinPdf: false}), {text: capture.text});
    assert.deepEqual(prepareForPaste(capture, {original: true}), {text: capture.text});
    assert.deepEqual(prepareForPaste(capture, {asImage: true}), {text: '', imagePath: '/data/images/h.png'});
});

test('the text read in an image can be pasted instead of the image', () => {
    const image = {id: 'i', kind: 'image', text: '', hash: 'i', createdAt: 1, imagePath: '/data/images/i.png', ocrText: 'Q3\n4,2 M€'};
    assert.deepEqual(prepareForPaste(image), {text: '', imagePath: '/data/images/i.png'});
    assert.deepEqual(prepareForPaste(image, {asText: true}), {text: 'Q3\n4,2 M€'});
    assert.deepEqual(prepareForPaste({...image, ocrText: undefined}, {asText: true}), {text: '', imagePath: '/data/images/i.png'});
});

test('captures in a row fold into one burst', () => {
    const app = {name: 'Capture', bundle: 'io.github.perloudo.clipdeck.capture'};
    const items = [3, 2, 1].map(n => ({id: `c${n}`, createdAt: n * 30_000, app, capture: true}));
    const groups = groupBursts(items);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].type, 'group');
});
