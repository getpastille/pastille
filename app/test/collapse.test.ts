import {test} from 'node:test';
import assert from 'node:assert/strict';

import {collapsedStart} from '../src/rowtext.ts';

// What the list shows of a copy: its spaces collapsed, trimmed, cut at `max`. Done on the first
// characters only, it must give exactly what collapsing the whole text gave.
const reference = (text: string, max: number) => text.replace(/\s+/g, ' ').trim().slice(0, max);

test('a row title is the start of the text, spaces collapsed, as if the whole text were collapsed', () => {
    const pieces = ['a', 'é', '1', '😀', ' ', '  ', '\n', '\t', ' ', ' ', '﻿', '　', 'word', '\r\n'];
    let seed = 7;
    const next = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
    };
    for (let n = 0; n < 5000; n++) {
        const length = Math.floor(next() * 400);
        let text = '';
        for (let i = 0; i < length; i++) text += pieces[Math.floor(next() * pieces.length)];
        for (const max of [0, 1, 5, 240]) assert.equal(collapsedStart(text, max), reference(text, max), JSON.stringify({text, max}));
    }
    assert.equal(collapsedStart(' '.repeat(10_000) + 'x', 240), 'x');
    assert.equal(collapsedStart('a' + ' '.repeat(10_000) + 'b', 2), 'a ');
});
