import {test} from 'node:test';
import assert from 'node:assert/strict';

import * as M from '@pastille/core/model';

import {historySections} from '../src/entries.ts';
import {words} from '../src/i18n.ts';
import {rowDetail, sectionTitle} from '../src/rowtext.ts';
import type {Item} from '../src/types';

const w = words('en');
const now = new Date(2026, 11, 2, 15, 0).getTime();
const copy = (id: string, over: Partial<Item> = {}): Item =>
    ({id, kind: 'text', text: id, hash: `h-${id}`, createdAt: now - 60_000, ...over});

test('pinned for a while, a copy sits on top under its own heading, then goes back to its place', () => {
    const items = [copy('a'), copy('b', {pinnedUntil: now + 3_600_000}), copy('c', {createdAt: now - 86_400_000})];
    const sections = historySections(items, {text: '', now});
    assert.deepEqual(sections.map(s => [s.key, s.entries.map(e => e.item.id)]), [['pinned', ['b']], ['today', ['a']], ['yesterday', ['c']]]);
    assert.equal(sectionTitle(sections[0], w), 'Pinned for now');
    const later = historySections(items, {text: '', now: now + 3_600_000});
    assert.deepEqual(later.map(s => [s.key, s.entries.map(e => e.item.id)]), [['today', ['a', 'b']], ['yesterday', ['c']]]);
});

test('the row of a pinned copy says until when', () => {
    const until = new Date(2026, 11, 2, 16, 0).getTime();
    assert.match(rowDetail(copy('b', {pinnedUntil: until}), {hideSecrets: true}, w, now), /^pinned until 16:00 · /);
    const tomorrow = new Date(2026, 11, 3, 0, 0).getTime();
    assert.match(rowDetail(copy('b', {pinnedUntil: tomorrow}), {hideSecrets: true}, w, now), /^pinned until tomorrow · /);
    assert.doesNotMatch(rowDetail(copy('b', {pinnedUntil: now - 1}), {hideSecrets: true}, w, now), /pinned/);
});

test('pinning sets or clears the time on the copies, nothing else', () => {
    const state = {items: [copy('a'), copy('b')], boards: M.emptyState().boards};
    const pinned = M.pinFor(state, ['b'], now + 1000);
    assert.equal(pinned.items[1].pinnedUntil, now + 1000);
    assert.equal(pinned.items[0], state.items[0]);
    assert.equal(M.pinFor(pinned, ['b'], null).items[1].pinnedUntil, undefined);
});
