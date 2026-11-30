// SPDX-License-Identifier: MIT
// The contract between the palette and its hosts (app/src/native.ts), checked at every change:
// every command the palette asks is answered by the Mac app and by the GNOME Shell extension, and
// the palette stays free of any host's own code.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join, resolve} from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const read = path => readFileSync(join(root, path), 'utf8');
const sources = dir => readdirSync(join(root, dir)).filter(f => /\.(ts|js)$/.test(f)).map(f => [join(dir, f), read(join(dir, f))]);

/** The commands the palette asks: invoke('name' … or invoke<T>('name' …, and the OCR's own two. */
function asked() {
    const names = new Set();
    for (const [, code] of sources('app/src'))
        for (const m of code.matchAll(/invoke(?:<[^>]*>)?\('([a-z_]+)'/g)) names.add(m[1]);
    for (const m of read('app/src/store.ts').matchAll(/command: '([a-z_]+)'/g)) names.add(m[1]);
    return names;
}

test('the palette asks commands, and both hosts answer every one', () => {
    const commands = asked();
    assert.ok(commands.size >= 15, `found ${[...commands]}`);
    const swift = new Set([...read('macos/Sources/Pastille/Backend.swift').matchAll(/case "([a-z_]+)"/g)].map(m => m[1]));
    const gnome = new Set([...read('linux/lib/backend.js').matchAll(/case '([a-z_]+)'/g)].map(m => m[1]));
    for (const c of commands) {
        assert.ok(swift.has(c), `the Mac app does not answer ${c}`);
        assert.ok(gnome.has(c), `the GNOME Shell extension does not answer ${c}`);
    }
});

test('the palette and the core use no host of their own: no Tauri, no GNOME, no DOM in host.ts', () => {
    for (const [path, code] of [...sources('app/src'), ...sources('core/src')]) {
        assert.doesNotMatch(code, /@tauri-apps|src-tauri/, path);
        assert.doesNotMatch(code, /from 'gi:\/\/|resource:\/\/\/org\/gnome/, path);
    }
    assert.doesNotMatch(read('app/src/host.ts'), /document\.|HTMLElement/);
});
