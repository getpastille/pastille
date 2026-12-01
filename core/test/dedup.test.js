// SPDX-License-Identifier: MIT
// A copy made again is one row, back on top, and keeps everything both copies said: where and when
// each was made, its formats, its boards.
import {test} from 'node:test';
import assert from 'node:assert/strict';

import * as M from '../src/model.js';
import {findItems} from '../src/query.js';
import {prune} from '../src/retention.js';

const DAY_MS = 86_400_000;
const mail = {name: 'Mail', bundle: 'com.apple.mail'};
const safari = {name: 'Safari', bundle: 'com.apple.Safari'};
const copy = (id, over = {}) => ({id, kind: 'text', text: 'Invoice 42', hash: 'h-invoice', createdAt: 0, ...over});

test('a copy made again is one row, back on top, with its id and one more copy', () => {
    let s = M.addItem(M.emptyState(), copy('first', {createdAt: 1}));
    s = M.addItem(s, copy('other', {text: 'other', hash: 'h-other', createdAt: 2}));
    s = M.addItem(s, copy('again', {createdAt: 3}));
    assert.deepEqual(s.items.map(i => i.id), ['first', 'other']);
    assert.equal(s.items[0].copies, 2);
    assert.equal(s.items[0].createdAt, 3);
});

test('a copy made again remembers where and when each earlier copy was made', () => {
    let s = M.addItem(M.emptyState(), copy('a', {createdAt: 1, app: mail, source: {title: 'Re: invoice'}}));
    s = M.addItem(s, copy('b', {createdAt: 2, app: safari, source: {title: 'Billing', url: 'https://shop.example/billing'}}));
    s = M.addItem(s, copy('c', {createdAt: 3, app: mail, source: {title: 'Re: invoice'}}));
    const [merged] = s.items;
    assert.deepEqual(merged.app, mail, 'the latest app, where ⌘O goes back to');
    assert.deepEqual(merged.origins, [
        {copiedAt: 2, app: safari, source: {title: 'Billing', url: 'https://shop.example/billing'}},
        {copiedAt: 1, app: mail, source: {title: 'Re: invoice'}},
    ]);
});

test('the earlier copies a copy remembers are capped, its count is not', () => {
    let s = M.emptyState();
    for (let at = 1; at <= M.ORIGINS_KEPT + 5; at++) s = M.addItem(s, copy(`c${at}`, {createdAt: at}));
    assert.equal(s.items[0].copies, M.ORIGINS_KEPT + 5);
    assert.equal(s.items[0].origins.length, M.ORIGINS_KEPT);
    assert.equal(s.items[0].origins[0].copiedAt, M.ORIGINS_KEPT + 4, 'the most recent are kept');
});

test('a plain copy of a rich copy keeps its formatting, a rich copy of a plain one brings it', () => {
    const rich = {html: '<b>Invoice 42</b>', rtf: '{\\rtf1 Invoice 42}'};
    let s = M.addItem(M.emptyState(), copy('a', {createdAt: 1, ...rich}));
    s = M.addItem(s, copy('b', {createdAt: 2}));
    assert.equal(s.items[0].html, rich.html);
    assert.equal(s.items[0].rtf, rich.rtf);

    let t = M.addItem(M.emptyState(), copy('a', {createdAt: 1}));
    t = M.addItem(t, copy('b', {createdAt: 2, html: rich.html}));
    assert.equal(t.items.length, 1);
    assert.equal(t.items[0].html, rich.html);
    assert.equal(t.items[0].rtf, undefined);
});

test('a copy made again keeps its boards, its favourite, its uses and its text read', () => {
    let s = M.addItem(M.emptyState(), copy('a', {createdAt: 1, kind: 'image', text: '', imagePath: '/i/a.png'}));
    s = M.setOcr(s, 'a', 'Invoice 42');
    s = M.recordPaste(s, 'a', 2);
    s = M.pinToBoard(s, M.DEFAULT_BOARD_ID, s.items[0], 'pin');
    s = M.addItem(s, copy('b', {createdAt: 3, kind: 'image', text: '', imagePath: '/i/a.png'}));
    assert.equal(s.items.length, 1);
    assert.equal(s.items[0].ocrText, 'Invoice 42');
    assert.equal(s.items[0].uses, 1);
    assert.deepEqual(s.boards[0].items.map(i => i.hash), ['h-invoice']);
});

test('a search finds a copy made again by any app and any day it was copied on', () => {
    const now = Date.UTC(2026, 10, 30, 12);
    let s = M.addItem(M.emptyState(), copy('a', {createdAt: now - 2 * DAY_MS, app: mail}));
    s = M.addItem(s, copy('b', {createdAt: now, app: safari}));
    assert.equal(findItems(s.items, 'app:mail', now).length, 1);
    assert.equal(findItems(s.items, 'app:safari', now).length, 1);
    const twoDaysAgo = new Date(now - 2 * DAY_MS).toLocaleDateString('en', {weekday: 'long'}).toLowerCase();
    assert.equal(findItems(s.items, twoDaysAgo, now).length, 1);
});

test('the retention forgets the earlier copies older than it keeps', () => {
    const now = 100 * DAY_MS;
    let s = M.addItem(M.emptyState(), copy('a', {createdAt: now - 10 * DAY_MS, app: mail}));
    s = M.addItem(s, copy('b', {createdAt: now - 2 * DAY_MS, app: safari}));
    s = M.addItem(s, copy('c', {createdAt: now}));
    const pruned = prune(s, {now, keepDays: 7, hideSecrets: false});
    assert.deepEqual(pruned.items[0].origins.map(o => o.copiedAt), [now - 2 * DAY_MS]);
});
