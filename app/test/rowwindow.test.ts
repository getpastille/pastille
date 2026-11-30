import {test} from 'node:test';
import assert from 'node:assert/strict';

import {historySections} from '../src/entries.ts';
import {words} from '../src/i18n.ts';
import {rows, type RowSource} from '../src/rowlist.ts';
import {NO_MARKS} from '../src/selection.ts';
import {DEFAULT_SETTINGS} from '../src/settings.ts';
import type {Item} from '../src/types.ts';

/** The list of a history of `count` copies, one an hour, the newest first, focused on `focus`. */
function listOf(count: number, focus = 0): RowSource {
    const now = Date.now();
    const items = Array.from({length: count}, (_, i): Item => ({
        id: `c${i}`, kind: 'text', text: `copy number ${i}`, hash: `h${i}`, createdAt: now - i * 3_600_000,
    } as Item));
    return {sections: historySections(items, {text: ''}, []), v: {focus, marks: NO_MARKS},
        settings: DEFAULT_SETTINGS, w: words('en')};
}

test('a window of rows is exactly that slice of the whole list, with the same count and focus', () => {
    const list = listOf(300);
    const all = rows(list);
    assert.ok(all.rowCount > 300, 'day sections and copies');
    for (const [from, count] of [[0, 20], [37, 15], [290, 40], [all.rowCount - 5, 50]]) {
        const window = rows(list, {from, count});
        assert.deepEqual(window.rows, all.rows.slice(from, from + count));
        assert.equal(window.rowCount, all.rowCount);
        assert.equal(window.focusRow, all.focusRow);
        assert.deepEqual(window.sectionRows, all.rows.flatMap((r, i) => r.type === 'section' ? [i] : []));
    }
});

test('the focused row is found even outside the window', () => {
    const list = listOf(200, 150);
    const all = rows(list);
    const focused = all.rows[all.focusRow];
    assert.ok(focused.type === 'item' && focused.index === 150 && focused.focused);
    assert.equal(rows(list, {from: 0, count: 10}).focusRow, all.focusRow);
});

test('a window builds only its rows: ten thousand copies, fifteen rows built', () => {
    const window = rows(listOf(10_000), {from: 0, count: 15});
    assert.equal(window.rows.length, 15);
    assert.ok(window.rowCount > 10_000);
});
