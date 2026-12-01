import {test} from 'node:test';
import assert from 'node:assert/strict';

import {UNDO_DEPTH, UNDO_KEEP_MS, expire, pop, push} from '../src/undo.ts';

test('undo: the latest deletion comes back first, and only so many are kept', () => {
    let stack = push(push([], 'a', 0), 'b', 1);
    const [top, rest] = pop(stack);
    assert.equal(top, 'b');
    assert.equal(pop(rest)[0], 'a');
    assert.deepEqual(pop([]), [null, []]);
    for (let i = 0; i < UNDO_DEPTH + 5; i++) stack = push(stack, `s${i}`, i);
    assert.equal(stack.length, UNDO_DEPTH);
    assert.equal(pop(stack)[0], `s${UNDO_DEPTH + 4}`);
});

test('undo: what was deleted leaves memory once it can no longer be brought back', () => {
    const stack = push(push([], 'cleared history', 0), 'one copy', UNDO_KEEP_MS / 2);
    assert.deepEqual(expire(stack, UNDO_KEEP_MS - 1).map(e => e.state), ['cleared history', 'one copy']);
    assert.deepEqual(expire(stack, UNDO_KEEP_MS).map(e => e.state), ['one copy']);
    assert.deepEqual(expire(stack, UNDO_KEEP_MS * 2), []);
});

test('undo: the retention rules apply to the states kept for ⌘Z too', () => {
    const stack = push([], ['note', 'expired secret'], 0);
    const pruned = expire(stack, 1, items => items.filter(i => i !== 'expired secret'));
    assert.deepEqual(pruned.map(e => e.state), [['note']]);
    assert.deepEqual(expire(stack, 1).map(e => e.state), [['note', 'expired secret']], 'without rules, kept as is');
});
