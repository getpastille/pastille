// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import {test} from 'node:test';

import {isShortcut, shortcutOf} from '../src/shortcut.ts';

const press = (key: string, code: string, mods: Partial<Record<'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey', boolean>> = {}) =>
    ({key, code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods});

test('shortcut: a modifier and a key make a shortcut, written in a fixed order', () => {
    assert.equal(shortcutOf(press('p', 'KeyP', {ctrlKey: true}), false), 'Ctrl+P');
    assert.equal(shortcutOf(press('V', 'KeyV', {metaKey: true, shiftKey: true}), true), 'Shift+Cmd+V');
    assert.equal(shortcutOf(press('v', 'KeyV', {metaKey: true, altKey: true}), false), 'Alt+Super+V');
    assert.equal(shortcutOf(press('F5', 'F5', {altKey: true}), false), 'Alt+F5');
    assert.equal(shortcutOf(press(' ', 'Space', {ctrlKey: true}), false), 'Ctrl+Space');
});

test('shortcut: a digit is read by its place, so ⇧ does not turn it into a sign', () => {
    assert.equal(shortcutOf(press('&', 'Digit1', {ctrlKey: true}), false), 'Ctrl+1');
});

test('shortcut: modifiers alone, Shift alone or a key alone are not shortcuts yet', () => {
    assert.equal(shortcutOf(press('Control', 'ControlLeft', {ctrlKey: true}), false), null);
    assert.equal(shortcutOf(press('P', 'KeyP', {shiftKey: true}), false), null);
    assert.equal(shortcutOf(press('p', 'KeyP'), false), null);
    assert.equal(shortcutOf(press('Enter', 'Enter', {ctrlKey: true}), false), null);
});

test('shortcut: what comes back from disk is checked the same way', () => {
    for (const ok of ['Ctrl+P', 'Cmd+Shift+V', 'Super+Alt+F12', 'Ctrl+Alt+Space'])
        assert.ok(isShortcut(ok), ok);
    for (const bad of ['', 'P', 'Shift+P', 'Ctrl+Ctrl+P', 'Hyper+P', 'Ctrl+p', 'Cmd+Super+P', 'Ctrl+F25'])
        assert.ok(!isShortcut(bad), bad);
});
