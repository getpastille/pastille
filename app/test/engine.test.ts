import {test} from 'node:test';
import assert from 'node:assert/strict';

import {createEngine, type Row} from '../src/engine.ts';

const NOW = Date.UTC(2026, 10, 28, 12);
const text = (t: string, at = NOW) => ({kind: 'text' as const, text: t, hash: `h-${t}`, copiedAt: at});
const items = (rows: Row[]) => rows.filter(r => r.type === 'item');

test('the engine lists copies newest first under their day, numbered for ⌘1…⌘9', () => {
    const e = createEngine();
    e.load('', {lang: 'fr'});
    e.addClip(text('un', NOW - 2000), 'a');
    e.addClip(text('deux', NOW - 1000), 'b');
    const rows = e.rows('', NOW);
    assert.deepEqual(rows[0], {type: 'section', title: 'Aujourd’hui'});
    assert.deepEqual(items(rows).map(r => r.type === 'item' && [r.title, r.number]), [['deux', 1], ['un', 2]]);
});

test('search, secrets and paste go through the shared core', () => {
    const e = createEngine();
    e.load('', {lang: 'en', hideSecrets: true, cleanLinks: true});
    e.addClip(text('https://shop.example/item?id=7&utm_source=news'), 'link');
    e.addClip(text('sk-live-4f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c'), 'key');
    const keyRow = items(e.rows('', NOW)).find(r => r.type === 'item' && r.id === 'key');
    assert.ok(keyRow && keyRow.type === 'item' && !keyRow.title.includes('4f9a8b7c'));
    assert.deepEqual(items(e.rows('shop', NOW)).map(r => r.type === 'item' && r.id), ['link']);
    assert.equal(e.paste('link', false, NOW)?.text, 'https://shop.example/item?id=7');
    assert.equal(e.paste('link', true, NOW)?.text, 'https://shop.example/item?id=7&utm_source=news');
});

test('an image waits to be read once, then takes its text as title', () => {
    const e = createEngine();
    e.load('', {lang: 'en'});
    assert.equal(e.addClip({kind: 'image', text: '', hash: 'img', imagePath: '/i.png', copiedAt: NOW}, 'img'), 'img');
    assert.deepEqual(e.unread(), [{id: 'img', imagePath: '/i.png'}]);
    e.setOcr('img', 'Invoice 12\nPaid');
    assert.deepEqual(e.unread(), []);
    const row = items(e.rows('', NOW))[0];
    assert.ok(row.type === 'item' && row.title === 'Invoice 12' && row.imagePath === '/i.png');
});

test('the state survives a save and a load', () => {
    const e = createEngine();
    e.load('', {});
    e.addClip(text('kept'), 'k');
    e.toggleKeep('k');
    const again = createEngine();
    again.load(e.stateJson(), {});
    assert.deepEqual(again.rows('', NOW)[0], {type: 'section', title: 'Kept'});
});
