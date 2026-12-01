// SPDX-License-Identifier: MIT
// One search, no syntax: a word finds a copy by its text, the text read in its image, the app it
// was copied in, the page or window it came from, its link or its file name.
import {test} from 'node:test';
import assert from 'node:assert/strict';

import * as M from '../src/model.js';
import {findItems} from '../src/query.js';

const copy = (id, over = {}) => ({id, kind: 'text', text: '', hash: id, createdAt: 0, ...over});
const found = (items, query) => findItems([...items], query).map(i => i.id);

const items = [
    copy('text', {text: 'Quarterly numbers'}),
    copy('image', {kind: 'image', ocrText: 'Boarding pass, seat 14C'}),
    copy('app', {text: 'npm run build', app: {name: 'Ghostty', bundle: 'com.mitchellh.ghostty'}}),
    copy('page', {text: 'Lyon Part-Dieu', source: {title: 'Train tickets to Lyon', url: 'https://sncf-connect.example/booking'}}),
    copy('file', {kind: 'file', text: 'contract-signed.pdf', files: ['/Users/me/Documents/contract-signed.pdf']}),
];

test('a word finds a copy by its text or the text read in its image', () => {
    assert.deepEqual(found(items, 'quarterly'), ['text']);
    assert.deepEqual(found(items, 'boarding'), ['image']);
});

test('a word finds a copy by the app it was copied in', () => {
    assert.deepEqual(found(items, 'ghostty'), ['app']);
});

test('a word finds a copy by the title of its page or window', () => {
    assert.deepEqual(found(items, 'tickets'), ['page']);
});

test('a word finds a copy by its page address', () => {
    assert.deepEqual(found(items, 'sncf'), ['page']);
});

test('a word finds a copy by its file name', () => {
    assert.deepEqual(found(items, 'contract'), ['file']);
});

test('a word finds a copy made again by the app and page of an earlier copy', () => {
    let s = M.addItem(M.emptyState(), copy('a', {text: 'Invoice 42', createdAt: 1, app: {name: 'Mail', bundle: 'com.apple.mail'},
        source: {title: 'Re: your order'}}));
    s = M.addItem(s, copy('b', {hash: 'a', text: 'Invoice 42', createdAt: 2, app: {name: 'Safari', bundle: 'com.apple.Safari'}}));
    assert.deepEqual(found(s.items, 'mail order'), ['a']);
});

test('the words may come from different places: the text and the app', () => {
    assert.deepEqual(found(items, 'npm ghostty'), ['app']);
});
