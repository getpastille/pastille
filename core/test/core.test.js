import {test} from 'node:test';
import assert from 'node:assert/strict';

import {classify, parseUriList} from '../src/classify.js';
import {search, normalize, editDistance, dayBucket, dayKey} from '../src/search.js';
import {expandTemplate} from '../src/template.js';
import * as M from '../src/model.js';

test('classify: lien, code, texte, fichiers, image', () => {
    assert.equal(classify({text: 'https://example.org/a?b=1'}), 'link');
    assert.equal(classify({text: 'www.ubuntu.com'}), 'link');
    assert.equal(classify({text: 'mailto:a@b.fr'}), 'link');
    assert.equal(classify({text: 'Bonjour, ceci est une phrase.'}), 'text');
    assert.equal(classify({text: 'const a = (b) => { return b * 2; };'}), 'code');
    assert.equal(classify({text: 'def f(x):\n    return x + 1\n'}), 'code');
    assert.equal(classify({text: 'SELECT id, name FROM users WHERE id = 1;'}), 'code');
    assert.equal(classify({text: 'voir https://a.fr et https://b.fr'}), 'text');
    assert.equal(classify({uris: ['file:///tmp/a.txt']}), 'file');
    assert.equal(classify({image: true}), 'image');
});

test('parseUriList: format GNOME et text/uri-list', () => {
    assert.deepEqual(parseUriList('copy\nfile:///a/b.txt\nfile:///c%20d.png'),
        ['file:///a/b.txt', 'file:///c%20d.png']);
    assert.deepEqual(parseUriList('# commentaire\r\nfile:///x\r\n'), ['file:///x']);
    assert.deepEqual(parseUriList('cut\n'), []);
});

test('normalize: minuscules et sans accents', () => {
    assert.equal(normalize('Été Déjà ÇA'), 'ete deja ca');
});

const item = (id, over = {}) => ({id, kind: 'text', text: '', hash: id, createdAt: 0, ...over});

test('search: tous les mots, accents ignorés, OCR inclus, filtre de type', () => {
    const items = [
        item('1', {text: 'Facture électricité'}),
        item('2', {kind: 'image', text: '', ocrText: 'Capture: facture EDF'}),
        item('3', {kind: 'link', text: 'https://edf.fr'}),
        item('4', {kind: 'file', text: '', uris: ['file:///home/u/facture.pdf']}),
    ];
    assert.deepEqual(search(items, 'facture').map(i => i.id), ['1', '2', '4']);
    assert.deepEqual(search(items, 'FACTURE electricite').map(i => i.id), ['1']);
    assert.deepEqual(search(items, 'edf').map(i => i.id), ['2', '3']);
    assert.deepEqual(search(items, 'facture', 'image').map(i => i.id), ['2']);
    assert.equal(search(items, '').length, 4);
});

test('template: date, heure, presse-papier, jetons inconnus conservés', () => {
    const now = new Date(2026, 10, 26, 9, 5);
    const out = expandTemplate('Le {{date}} à {{time}} : {{clipboard}} {{inconnu}}',
        {now, clipboard: 'X'});
    assert.equal(out, 'Le 26/11/2026 à 09:05 : X {{inconnu}}');
});

test('addItem: ajoute en tête, déduplique par hash, tronque, sans muter', () => {
    const s0 = M.emptyState();
    const s1 = M.addItem(s0, item('a'), 2);
    const s2 = M.addItem(s1, item('b'), 2);
    const s3 = M.addItem(s2, item('a2', {hash: 'a'}), 2);
    assert.deepEqual(s3.items.map(i => i.hash), ['a', 'b']);
    assert.equal(s3.items[0].id, 'a', "l'élément dédupliqué garde son id");
    const s4 = M.addItem(s3, item('c'), 2);
    assert.deepEqual(s4.items.map(i => i.id), ['c', 'a']);
    assert.equal(s0.items.length, 0);
    assert.equal(s1.items.length, 1);
});

test('addItem: les éléments marqués favoris survivent à la troncature', () => {
    let s = M.addItem(M.emptyState(), item('keep', {starred: true}), 1);
    s = M.addItem(s, item('x'), 1);
    assert.deepEqual(s.items.map(i => i.id).sort(), ['keep', 'x']);
});

test('boards: créer, épingler (copie), retirer, supprimer', () => {
    let s = M.emptyState();
    assert.equal(s.boards.length, 1, 'un tableau par défaut');
    s = M.addBoard(s, 'b2', 'Réponses mail');
    s = M.addItem(s, item('i1', {text: 'Bonjour'}), 10);
    s = M.pinToBoard(s, 'b2', s.items[0], 'p1');
    s = M.pinToBoard(s, 'b2', s.items[0], 'p2');
    const b = s.boards.find(x => x.id === 'b2');
    assert.equal(b.items.length, 1, "pas de doublon d'épingle");
    assert.equal(b.items[0].text, 'Bonjour');
    s = M.removeItem(s, 'i1');
    assert.equal(s.boards.find(x => x.id === 'b2').items.length, 1, "l'épingle survit à l'historique");
    s = M.unpinFromBoard(s, 'b2', 'p1');
    assert.equal(s.boards.find(x => x.id === 'b2').items.length, 0);
    s = M.removeBoard(s, 'b2');
    assert.equal(s.boards.some(x => x.id === 'b2'), false);
});

test('paste stack: FIFO', () => {
    let s = M.emptyState();
    s = M.pushStack(s, item('1'), 's1');
    s = M.pushStack(s, item('2'), 's2');
    const [first, s2] = M.popStack(s);
    assert.equal(first.text, '');
    assert.equal(first.hash, '1');
    assert.equal(s2.stack.length, 1);
    const [second, s3] = M.popStack(s2);
    assert.equal(second.hash, '2');
    const [none, s4] = M.popStack(s3);
    assert.equal(none, null);
    assert.equal(s4.stack.length, 0);
});

test('export/import de tableau: format validé, nouveaux ids', () => {
    let s = M.addBoard(M.emptyState(), 'b', 'Snippets');
    s = M.pinToBoard(s, 'b', item('x', {text: 'Hello {{date}}'}), 'p');
    const data = M.exportBoard(s.boards.find(x => x.id === 'b'));
    assert.equal(data.format, 'pastille-board');
    const t = M.importBoard(M.emptyState(), JSON.parse(JSON.stringify(data)), (() => {
        let n = 0;
        return () => `new${n++}`;
    })());
    const imported = t.boards.find(x => x.name === 'Snippets');
    assert.ok(imported);
    assert.equal(imported.items[0].text, 'Hello {{date}}');
    assert.notEqual(imported.id, 'b');
    assert.throws(() => M.importBoard(M.emptyState(), {format: 'autre'}, () => 'z'), /format/i);
    assert.throws(() => M.importBoard(M.emptyState(), {format: 'pastille-board', version: 1, name: 'x', items: [{kind: 'bad'}]}, () => 'z'), /élément/i);
});

test('import de tableau: un fichier exporté sous le premier nom (Clipdeck) s’importe encore', () => {
    const legacy = {format: 'clipdeck-board', version: 1, name: 'Ancien', items: [{kind: 'text', text: 'Hello', hash: 'h', createdAt: 1}]};
    const t = M.importBoard(M.emptyState(), legacy, () => 'n');
    assert.equal(t.boards.find(x => x.name === 'Ancien').items[0].text, 'Hello');
});

test('referencedImages: images de l’historique, des tableaux et de la pile', () => {
    let s = M.addItem(M.emptyState(), item('a', {kind: 'image', imagePath: '/i/a.png'}), 10);
    s = M.pinToBoard(s, s.boards[0].id, item('b', {kind: 'image', imagePath: '/i/b.png'}), 'p');
    s = M.pushStack(s, item('c', {kind: 'image', imagePath: '/i/c.png'}), 's');
    assert.deepEqual([...M.referencedImages(s)].sort(), ['/i/a.png', '/i/b.png', '/i/c.png']);
});

test('setOcr et loadState tolérant', () => {
    let s = M.addItem(M.emptyState(), item('a', {kind: 'image'}), 10);
    s = M.setOcr(s, 'a', 'texte lu');
    assert.equal(s.items[0].ocrText, 'texte lu');
    assert.deepEqual(M.loadState('pas du json').boards.length, 1);
    assert.equal(M.loadState(JSON.stringify(s)).items[0].ocrText, 'texte lu');
});

test('search: tolère une faute de frappe, exacts classés avant les approchés', () => {
    const items = [
        item('1', {text: 'facteur de charge'}),
        item('2', {text: 'facture EDF'}),
        item('3', {text: 'rien à voir'}),
    ];
    assert.deepEqual(search(items, 'factrue').map(i => i.id), ['2']);
    assert.deepEqual(search(items, 'facture').map(i => i.id), ['2']);
    assert.deepEqual(search(items, 'factur').map(i => i.id), ['2', '1'], 'exact (préfixe) puis approché');
    assert.deepEqual(search(items, 'fac').map(i => i.id), ['1', '2'], 'mots courts : préfixe exact seulement');
});

test('editDistance: Levenshtein avec transposition (OSA)', () => {
    assert.equal(editDistance('chat', 'chats'), 1);
    assert.equal(editDistance('cat', 'dog'), 3);
    assert.equal(editDistance('factrue', 'facture'), 1, 'inversion de deux lettres = 1');
});

test('dayBucket: Aujourd’hui / Hier / Plus ancien', () => {
    const now = new Date(2026, 10, 26, 15, 0).getTime();
    assert.equal(dayBucket(new Date(2026, 10, 26, 0, 5).getTime(), now), 'Aujourd’hui');
    assert.equal(dayBucket(new Date(2026, 10, 25, 23, 0).getTime(), now), 'Hier');
    assert.equal(dayBucket(new Date(2026, 10, 20).getTime(), now), 'Plus ancien');
});

test('multi-selection: bulk delete, unpin, unstack and star', () => {
    let s = M.emptyState();
    for (const h of ['1', '2', '3'])
        s = M.addItem(s, {...item(h), id: `i${h}`}, 10);
    const before = s;
    s = M.removeItems(s, ['i1', 'i3']);
    assert.deepEqual(s.items.map(i => i.id), ['i2']);
    assert.equal(before.items.length, 3, "l'état d'origine n'est pas modifié");

    s = M.setStarred(before, ['i1', 'i2'], true);
    assert.deepEqual(s.items.filter(i => i.starred).map(i => i.id).sort(), ['i1', 'i2']);
    s = M.setStarred(s, ['i1'], false);
    assert.deepEqual(s.items.filter(i => i.starred).map(i => i.id), ['i2']);

    s = M.pinToBoard(before, M.DEFAULT_BOARD_ID, before.items[0], 'p1');
    s = M.pinToBoard(s, M.DEFAULT_BOARD_ID, before.items[1], 'p2');
    s = M.unpinItems(s, M.DEFAULT_BOARD_ID, ['p1', 'p2']);
    assert.equal(s.boards[0].items.length, 0);

    s = M.pushStack(before, before.items[0], 's1');
    s = M.pushStack(s, before.items[1], 's2');
    s = M.pushStack(s, before.items[2], 's3');
    s = M.removeStackItems(s, ['s1', 's3']);
    assert.deepEqual(s.stack.map(i => i.id), ['s2']);
});

test('dayKey: today / yesterday / older', () => {
    const now = new Date(2026, 10, 26, 12).getTime();
    assert.equal(dayKey(new Date(2026, 10, 26, 0, 5).getTime(), now), 'today');
    assert.equal(dayKey(new Date(2026, 10, 25, 23, 0).getTime(), now), 'yesterday');
    assert.equal(dayKey(new Date(2026, 10, 20).getTime(), now), 'older');
});

test('editItem replaces the text and drops the formatting', () => {
    const state = {...M.emptyState(), items: [{id: 'a', kind: 'text', text: 'old', hash: 'h1', createdAt: 1, html: '<b>old</b>', rtf: 'r'}, {id: 'b', kind: 'text', text: 'b', hash: 'h2', createdAt: 0}]};
    const next = M.editItem(state, 'a', 'new', 'h3');
    assert.deepEqual(next.items[0], {id: 'a', kind: 'text', text: 'new', hash: 'h3', createdAt: 1});
    assert.equal(next.items[1], state.items[1]);
    assert.equal(state.items[0].text, 'old');
});
