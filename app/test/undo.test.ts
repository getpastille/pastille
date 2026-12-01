import {test} from 'node:test';
import assert from 'node:assert/strict';

import {EMPTY_UNDO, UNDO_DEPTH, UNDO_KEEP_MS, expire, record, redo, undo, type UndoHistory} from '../src/undo.ts';

const deletion = {kind: 'delete', n: 1} as const;
const step = (h: UndoHistory<string>, before: string, after: string, at = 0) =>
    record(h, {before, after, gesture: deletion, at});

test('undo: the latest gesture is undone first, and only so many are kept', () => {
    let h = step(step(EMPTY_UNDO, 'a', 'b'), 'b', 'c');
    const [latest, rest] = undo(h);
    assert.equal(latest?.before, 'b');
    assert.equal(undo(rest)[0]?.before, 'a');
    assert.equal(undo(EMPTY_UNDO)[0], null);
    for (let i = 0; i < UNDO_DEPTH + 5; i++) h = step(h, `s${i}`, `s${i + 1}`, i);
    assert.equal(h.undo.length, UNDO_DEPTH);
    assert.equal(undo(h)[0]?.before, `s${UNDO_DEPTH + 4}`);
});

test('undo: what was undone can be redone, and a new gesture forgets it', () => {
    const h = step(step(EMPTY_UNDO, 'a', 'b'), 'b', 'c');
    const [, undone] = undo(h);
    const [again, redone] = redo(undone);
    assert.equal(again?.after, 'c');
    assert.equal(redo(redone)[0], null, 'nothing more to redo');
    assert.deepEqual(step(undone, 'b', 'x').redo, [], 'a new gesture drops what was undone');
});

test('undo: what was deleted leaves memory once it can no longer be brought back', () => {
    const h = step(step(EMPTY_UNDO, 'full', 'cleared', 0), 'one copy', 'none', UNDO_KEEP_MS / 2);
    const [, undone] = undo(h);
    assert.deepEqual(expire(h, UNDO_KEEP_MS - 1).undo.map(e => e.before), ['full', 'one copy']);
    assert.deepEqual(expire(h, UNDO_KEEP_MS).undo.map(e => e.before), ['one copy']);
    assert.deepEqual(expire(undone, UNDO_KEEP_MS * 2), EMPTY_UNDO);
});

test('undo: the retention rules apply to the states kept for ⌘Z and ⇧⌘Z too', () => {
    const h = record(EMPTY_UNDO, {before: ['note', 'expired secret'], after: ['note'], gesture: deletion, at: 0});
    const pruned = expire(h, 1, items => items.filter(i => i !== 'expired secret'));
    assert.deepEqual(pruned.undo.map(e => e.before), [['note']]);
    assert.deepEqual(expire(h, 1).undo.map(e => e.before), [['note', 'expired secret']], 'without rules, kept as is');
});
