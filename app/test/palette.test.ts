import {test} from 'node:test';
import assert from 'node:assert/strict';

import {command, type Context, type Press} from '../src/keys.ts';
import {NO_MARKS, extend, keepShown, selectAll, targets, toggle} from '../src/selection.ts';
import {TIPS, isLang, words} from '../src/i18n.ts';

const ctx = (over: Partial<Context> = {}): Context => ({
    mac: true, typingElsewhere: false, queryEmpty: true, queryTextSelected: false,
    hasMarks: false, helpOpen: false, canUndo: false, ...over,
});
const press = (key: string, over: Partial<Press> = {}): Press => ({key, meta: false, ctrl: false, shift: false, ...over});
const cmd = (key: string, over: Partial<Press> = {}) => press(key, {meta: true, ...over});

test('keys: ⌘A selects all, ⌫ deletes, ⌘Z undoes', () => {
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
    assert.equal(command(press('x'), ctx()), null);
});

test('keys: Ctrl on Linux, ⌘ on macOS', () => {
    assert.equal(command(press('a', {ctrl: true}), ctx()), null);
    assert.deepEqual(command(press('a', {ctrl: true}), ctx({mac: false})), {kind: 'selectAll'});
    assert.deepEqual(command(cmd('3'), ctx()), {kind: 'pasteNth', index: 2});
});

test('keys: Escape unmarks, closes the help, then closes', () => {
    assert.deepEqual(command(press('Escape'), ctx({hasMarks: true})), {kind: 'unmark'});
    assert.deepEqual(command(press('Escape'), ctx({helpOpen: true, hasMarks: true})), {kind: 'closeHelp'});
    assert.deepEqual(command(press('Escape'), ctx()), {kind: 'close'});
    assert.deepEqual(command(press('Escape'), ctx({typingElsewhere: true})), {kind: 'close'});
    assert.equal(command(press('Enter'), ctx({typingElsewhere: true})), null);
});

test('keys: ⇧↑↓ extends, Tab cycles, ⌘/ toggles the help', () => {
    assert.deepEqual(command(press('ArrowDown', {shift: true}), ctx()), {kind: 'extend', step: 1});
    assert.deepEqual(command(press('ArrowUp'), ctx()), {kind: 'move', step: -1});
    assert.deepEqual(command(press('Tab', {shift: true}), ctx()), {kind: 'tab', step: -1});
    assert.deepEqual(command(cmd('/'), ctx()), {kind: 'help'});
    assert.deepEqual(command(cmd('/'), ctx({helpOpen: true})), {kind: 'help'});
    assert.equal(command(press('Enter'), ctx({helpOpen: true})), null);
});

test('selection: toggle, range from the anchor, select all twice clears', () => {
    const shown = ['a', 'b', 'c', 'd'];
    const one = toggle(NO_MARKS, 'b', 1);
    assert.deepEqual([...one.ids], ['b']);
    assert.deepEqual([...extend(one, shown, 1, 3).ids], ['b', 'c', 'd']);
    assert.deepEqual([...extend(NO_MARKS, shown, 2, 0).ids], ['a', 'b', 'c']);
    assert.deepEqual([...toggle(one, 'b', 1).ids], []);
    const all = selectAll(NO_MARKS, shown);
    assert.equal(all.ids.size, 4);
    assert.equal(selectAll(all, shown), NO_MARKS);
    assert.equal(NO_MARKS.ids.size, 0);
});

test('selection: targets are the marks, else the focused item; hidden marks drop', () => {
    const shown = [{id: 'a'}, {id: 'b'}, {id: 'c'}];
    assert.deepEqual(targets(NO_MARKS, shown, 1), [{id: 'b'}]);
    assert.deepEqual(targets(NO_MARKS, [], 0), []);
    const marks = toggle(toggle(NO_MARKS, 'a', 0), 'c', 2);
    assert.deepEqual(targets(marks, shown, 1), [{id: 'a'}, {id: 'c'}]);
    assert.deepEqual([...keepShown(marks, ['a', 'b']).ids], ['a']);
    assert.equal(keepShown(marks, ['a', 'c']), marks);
});

test('i18n: English by default, variables filled, templates left as written', () => {
    const en = words('en');
    const fr = words('fr');
    assert.equal(en('tab.stack', {n: 3}), 'Stack · 3');
    assert.equal(fr('tab.stack', {n: 3}), 'Pile · 3');
    assert.equal(en('boards.snippet'), 'Snippet… {{date}} {{time}} {{clipboard}}');
    assert.equal(fr('flash.deleted', {n: 2, mod: '⌘'}), '2 supprimé(s) · ⌘Z pour annuler');
    assert.ok(isLang('fr') && !isLang('de') && !isLang(null));
    assert.ok(TIPS.every(key => en(key, {mod: '⌘', next: '⌘⇧B'}).length > 0));
});
