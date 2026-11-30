import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';

// Pastille makes no network request but the update check people agree to (Sparkle, macOS only):
// no telemetry, ever. This fails as soon as code that can reach the network appears elsewhere.

const ROOT = join(import.meta.dirname, '..', '..');
const SOURCES = ['app/src', 'core/src', 'engine', 'linux/lib', 'linux/ui', 'linux/extension.js', 'macos/Sources'];
const ALLOWED = new Set(['macos/Sources/Pastille/Updater.swift']);
const NETWORK = [
    /\bURLSession\b/, /\bNSURLConnection\b/, /\bNSURLSession\b/, /\bimport\s+Network\b/, /\bNWConnection\b/, /\bCFStream\w*/,
    /\bfetch\s*\(/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bnavigator\.sendBeacon\b/, /\bEventSource\b/,
    /\bSoup\b/, /\bSocketClient\b/, /\bGio\.Socket\b/, /\bResolver\b/, /\bSPU\w+/, /\bSUUpdater\b/,
];

function files(path: string): string[] {
    const full = join(ROOT, path);
    if (statSync(full).isFile()) return [path];
    return readdirSync(full).flatMap(name => files(join(path, name)));
}

/** The code of a file without its comments, so that a comment may name what the code must not do. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:])\/\/.*$/gm, '$1');

test('no code can reach the network, but the update check people agree to', () => {
    const found: string[] = [];
    for (const file of SOURCES.flatMap(files).filter(f => /\.(swift|js|ts|mjs)$/.test(f) && !f.includes('/test/'))) {
        if (ALLOWED.has(file)) continue;
        const text = code(readFileSync(join(ROOT, file), 'utf8'));
        for (const pattern of NETWORK) if (pattern.test(text)) found.push(`${relative('.', file)}: ${pattern}`);
    }
    assert.deepEqual(found, []);
});

test('the update check stays where it is allowed', () => {
    const updater = readFileSync(join(ROOT, 'macos/Sources/Pastille/Updater.swift'), 'utf8');
    assert.match(updater, /SPU\w+/, 'Sparkle is still what checks for updates');
});
