import {test} from 'node:test';
import assert from 'node:assert/strict';

import {command, type Context, type Press} from '../src/keys.ts';
import {LANGS, words} from '../src/i18n.ts';
import {TUTORIALS, filterTutorials, tutorialCard} from '../src/tutorials.ts';

const ctx = (over: Partial<Context> = {}): Context => ({
    typingElsewhere: false, queryEmpty: true, queryTextSelected: false, queryAllSelected: false,
    hasMarks: false, overlay: null, overlayQueryEmpty: true, canUndo: false, canRedo: false, onBoards: false, ...over,
});
const press = (key: string, over: Partial<Press> = {}): Press => ({key, meta: false, ctrl: false, alt: false, shift: false, ...over});

test('help: every tutorial has a title and a text in every language, and no two share an id', () => {
    assert.ok(TUTORIALS.length >= 8);
    assert.equal(new Set(TUTORIALS.map(t => t.id)).size, TUTORIALS.length);
    for (const lang of LANGS) {
        const w = words(lang);
        for (const t of TUTORIALS) {
            assert.ok(w(t.title).trim(), `${lang}: ${t.id} has a title`);
            assert.ok(w(t.text).trim(), `${lang}: ${t.id} has a text`);
        }
    }
});

test('help: the filter keeps the tutorials whose title has every typed word, accents ignored', () => {
    const w = words('fr');
    assert.equal(filterTutorials(TUTORIALS, '', w).length, TUTORIALS.length, 'nothing typed lists them all');
    const found = filterTutorials(TUTORIALS, 'FAVORIS', w);
    assert.deepEqual(found.map(t => t.id), ['favourites']);
    assert.deepEqual(filterTutorials(TUTORIALS, 'cle', w).map(t => t.id), filterTutorials(TUTORIALS, 'clé', w).map(t => t.id));
    assert.equal(filterTutorials(TUTORIALS, 'zzz', w).length, 0);
});

test('help: a card names its shortcut beside the title, and fills in the modifier keys', () => {
    const w = words('en');
    const actions = TUTORIALS.find(t => t.id === 'actions');
    assert.ok(actions);
    const card = tutorialCard(actions, w);
    assert.ok(card.keys.endsWith('K'));
    assert.doesNotMatch(card.title + card.text, /\{(mod|alt)\}/, 'no placeholder is left');
    const snippets = TUTORIALS.find(t => t.id === 'snippets');
    assert.ok(snippets);
    assert.match(tutorialCard(snippets, w).text, /\{\{date\}\}/, 'snippet variables are shown as they are typed');
    assert.equal(tutorialCard(TUTORIALS.find(t => t.id === 'secrets')!, w).keys, '');
});

test('keys: ← leaves the help list as it leaves ⌘K, and goes back from a tutorial to the list', () => {
    assert.deepEqual(command(press('ArrowLeft'), ctx({overlay: 'help'})), {kind: 'closeOverlay'});
    assert.equal(command(press('ArrowLeft'), ctx({overlay: 'help', overlayQueryEmpty: false})), null, 'the caret moves in the filter');
    assert.deepEqual(command(press('ArrowLeft'), ctx({overlay: 'tutorial'})), {kind: 'open', overlay: 'help'});
    assert.deepEqual(command(press('Escape'), ctx({overlay: 'tutorial'})), {kind: 'closeOverlay'});
});
