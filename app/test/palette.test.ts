import {test} from 'node:test';
import assert from 'node:assert/strict';

import {command, type Context, type Press} from '../src/keys.ts';
import {NO_MARKS, extend, keepShown, selectAll, targets, toggle} from '../src/selection.ts';
import {TIPS, isLang, plural, words} from '../src/i18n.ts';
import {bubbleText} from '../src/bubble.ts';
import {CAPTURE_SHORTCUTS, DEFAULT_SETTINGS, allowApp, excludeApp, median, normalizeSettings} from '../src/settings.ts';
import {flatten, historySections, itemsOf, parseQuery} from '../src/entries.ts';

const ctx = (over: Partial<Context> = {}): Context => ({
    mac: true, typingElsewhere: false, queryEmpty: true, queryTextSelected: false,
    hasMarks: false, overlay: null, canUndo: false, ...over,
});
const press = (key: string, over: Partial<Press> = {}): Press => ({key, meta: false, ctrl: false, alt: false, shift: false, ...over});
const cmd = (key: string, over: Partial<Press> = {}) => press(key, {meta: true, ...over});

test('keys: ↵ pastes, ⌥↵ pastes the original, ⇧↵ stacks', () => {
    assert.deepEqual(command(press('Enter'), ctx()), {kind: 'paste', original: false});
    assert.deepEqual(command(press('Enter', {alt: true}), ctx()), {kind: 'paste', original: true});
    assert.deepEqual(command(press('Enter', {shift: true}), ctx()), {kind: 'stack'});
});

test('keys: ⌘K, ⌘/, ⌘Y, ⌘E, ⌘T and ⌘, open their sheet; the same key closes it', () => {
    assert.deepEqual(command(cmd('k'), ctx()), {kind: 'open', overlay: 'actions'});
    assert.deepEqual(command(cmd('/'), ctx()), {kind: 'open', overlay: 'actions'});
    assert.deepEqual(command(cmd('y'), ctx()), {kind: 'open', overlay: 'preview'});
    assert.deepEqual(command(cmd('e'), ctx()), {kind: 'open', overlay: 'edit'});
    assert.deepEqual(command(cmd('t'), ctx()), {kind: 'open', overlay: 'boards'});
    assert.deepEqual(command(cmd(','), ctx()), {kind: 'open', overlay: 'settings'});
    assert.deepEqual(command(cmd('y'), ctx({overlay: 'preview'})), {kind: 'closeOverlay'});
    assert.equal(command(cmd('y'), ctx({overlay: 'actions'})), null);
    assert.equal(command(press('Enter'), ctx({overlay: 'actions'})), null);
});

test('keys: ⌘A selects all, ⌫ deletes, ⌘Z undoes only when there is something to undo', () => {
    assert.deepEqual(command(cmd('a'), ctx()), {kind: 'selectAll'});
    assert.deepEqual(command(press('Backspace'), ctx()), {kind: 'delete'});
    assert.deepEqual(command(cmd('Backspace'), ctx({queryEmpty: false})), {kind: 'delete'});
    assert.deepEqual(command(cmd('z'), ctx({canUndo: true})), {kind: 'undo'});
    assert.equal(command(cmd('z'), ctx()), null);
});

test('keys: the search field keeps its own editing keys', () => {
    assert.equal(command(press('Backspace'), ctx({queryEmpty: false})), null);
    assert.deepEqual(command(press('Backspace'), ctx({queryEmpty: false, hasMarks: true})), {kind: 'delete'});
    assert.equal(command(cmd('c'), ctx({queryTextSelected: true})), null);
    assert.equal(command(cmd('a'), ctx({queryTextSelected: true})), null);
    assert.equal(command(press('ArrowRight'), ctx({queryEmpty: false})), null);
    assert.equal(command(press('x'), ctx()), null);
});

test('keys: → and ← fold bursts; Ctrl replaces ⌘ off macOS', () => {
    assert.deepEqual(command(press('ArrowRight'), ctx()), {kind: 'unfold'});
    assert.deepEqual(command(press('ArrowLeft'), ctx()), {kind: 'fold'});
    assert.equal(command(press('a', {ctrl: true}), ctx()), null);
    assert.deepEqual(command(press('a', {ctrl: true}), ctx({mac: false})), {kind: 'selectAll'});
    assert.deepEqual(command(cmd('3'), ctx()), {kind: 'pasteNth', index: 2});
});

test('keys: Escape closes the sheet, then unselects, then closes the palette', () => {
    assert.deepEqual(command(press('Escape'), ctx({overlay: 'edit', hasMarks: true})), {kind: 'closeOverlay'});
    assert.deepEqual(command(press('Escape'), ctx({hasMarks: true})), {kind: 'unmark'});
    assert.deepEqual(command(press('Escape'), ctx()), {kind: 'close'});
    assert.deepEqual(command(press('Escape'), ctx({typingElsewhere: true})), {kind: 'close'});
    assert.equal(command(press('Enter'), ctx({typingElsewhere: true})), null);
});

test('selection: toggle, range from the anchor, select all twice clears', () => {
    const shown = ['a', 'b', 'c', 'd'];
    const one = toggle(NO_MARKS, 'b', 1);
    assert.deepEqual([...one.ids], ['b']);
    assert.deepEqual([...extend(one, shown, 1, 3).ids], ['b', 'c', 'd']);
    assert.deepEqual([...extend(NO_MARKS, shown, 2, 0).ids], ['a', 'b', 'c']);
    const all = selectAll(NO_MARKS, shown);
    assert.equal(all.ids.size, 4);
    assert.equal(selectAll(all, shown), NO_MARKS);
    assert.deepEqual(targets(NO_MARKS, [{id: 'a'}, {id: 'b'}], 1), [{id: 'b'}]);
    assert.deepEqual([...keepShown(toggle(one, 'd', 3), ['b']).ids], ['b']);
});

test('i18n: English by default, plural forms, templates left as written', () => {
    const en = words('en');
    const fr = words('fr');
    assert.equal(en('board.snippet'), 'New snippet… {{date}} {{clipboard}}');
    assert.equal(plural(en, 'status.ignored', 1), '1 password ignored today');
    assert.equal(plural(fr, 'status.ignored', 3), '3 mots de passe ignorés aujourd’hui');
    assert.ok(isLang('fr') && !isLang('de'));
    assert.ok(TIPS.every(key => en(key, {mod: '⌘', next: '⌘⇧B'}).length > 0 && fr(key).length > 0));
});

test('settings: invalid values fall back; apps are excluded once and allowed again', () => {
    assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
    const s = normalizeSettings({lang: 'de', keepDays: 3, cleanLinks: false, excludedApps: [{name: 'X', bundle: 'x'}, 7]});
    assert.equal(s.lang, 'en');
    assert.equal(s.keepDays, 0);
    assert.equal(s.cleanLinks, false);
    assert.deepEqual(s.excludedApps, [{name: 'X', bundle: 'x'}]);
    const safari = {name: 'Safari', bundle: 'com.apple.Safari'};
    const once = excludeApp(DEFAULT_SETTINGS, safari);
    assert.equal(excludeApp(once, safari), once);
    assert.deepEqual(allowApp(once, safari.bundle).excludedApps, []);
    assert.equal(median([]), null);
    assert.equal(median([30, 10, 20]), 20);
});

test('settings: ⌘P pastes, capture has its own shortcut, never ⌘C or a system capture', () => {
    assert.equal(DEFAULT_SETTINGS.openShortcut, 'Cmd+P');
    assert.equal(DEFAULT_SETTINGS.captureShortcut, 'Cmd+Shift+2');
    for (const taken of ['Cmd+C', 'Cmd+Shift+3', 'Cmd+Shift+4', 'Cmd+Shift+5', 'Cmd+P']) {
        assert.ok(!(CAPTURE_SHORTCUTS as readonly string[]).includes(taken), taken);
        assert.equal(normalizeSettings({captureShortcut: taken}).captureShortcut, 'Cmd+Shift+2', taken);
    }
    assert.equal(normalizeSettings({captureShortcut: 'Cmd+Alt+2'}).captureShortcut, 'Cmd+Alt+2');
});

test('entries: kept first, days, bursts folded, app: filter, search results flat', () => {
    const now = new Date(2026, 10, 27, 15).getTime();
    const safari = {name: 'Safari', bundle: 'com.apple.Safari'};
    const item = (id: string, at: number, extra = {}) => ({id, kind: 'text' as const, text: id, hash: id, createdAt: at, ...extra});
    const items = [
        item('s3', now - 1000, {app: safari}), item('s2', now - 2000, {app: safari}), item('s1', now - 3000, {app: safari}),
        item('old', now - 3 * 86_400_000), item('kept', now - 5 * 86_400_000, {starred: true}),
    ];
    const sections = historySections(items, {text: '', kind: 'all', unfolded: new Set(), now});
    assert.deepEqual(sections.map(s => s.key), ['kept', 'today', 'older']);
    assert.equal(sections[1].entries[0].type, 'group');
    assert.equal(itemsOf(sections[1].entries[0]).length, 3);
    const open = historySections(items, {text: '', kind: 'all', unfolded: new Set(['s3']), now});
    assert.equal(flatten(open).length, 1 + 4 + 1);
    const safariOnly = historySections(items, {text: 'app:safari', kind: 'all', unfolded: new Set(), now});
    assert.deepEqual(flatten(safariOnly).flatMap(itemsOf).map(i => i.id), ['s3', 's2', 's1']);
    assert.deepEqual(parseQuery('app:Safari invoice'), {app: 'safari', words: 'invoice'});
});

test('the capture bubble says what was copied, in the interface language', () => {
    assert.equal(bubbleText({kind: 'text', lines: 4, lang: 'en'}), 'Text copied · 4 lines');
    assert.equal(bubbleText({kind: 'text', lines: 1, lang: 'fr'}), 'Texte copié · 1 ligne');
    assert.equal(bubbleText({kind: 'image', lines: 0, lang: 'fr'}), 'Aucun texte trouvé · image copiée');
    assert.equal(bubbleText({kind: 'image', lines: 0, lang: 'xx'}), 'No text found · image copied');
});
