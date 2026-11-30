// SPDX-License-Identifier: MIT
// Both bundles of the palette start and draw with a fake native side, without the native apps:
// the macOS one in a bare V8 context shaped like JavaScriptCore's (no browser globals, `__native`
// given as Swift gives it), the GNOME Shell one checked for its sandbox wrapper. The GNOME Shell
// bundle is run for real by linux/test/engine.test.js, in GJS.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import {mkdtempSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import vm from 'node:vm';

const root = resolve(import.meta.dirname, '../..');
const out = mkdtempSync(join(tmpdir(), 'pastille-engine-'));
const build = target => {
    const file = join(out, `${target}.js`);
    execFileSync(join(root, 'engine/build.sh'), [target, file], {cwd: root, stdio: 'pipe'});
    return readFileSync(file, 'utf8');
};

const settings = {lang: 'en', openShortcut: 'Cmd+Shift+V', keepDays: 0, cleanLinks: true, rejoinPdf: true, tidyAi: true,
    hideSecrets: true, excludedApps: [], openAtLogin: true, pausedUntil: 0};

test('the JavaScriptCore bundle starts, takes the waiting copies and draws them, as the Mac app runs it', async () => {
    const called = [];
    const inbox = [{kind: 'text', text: 'from the Mac', hash: 'm1', copiedAt: Date.now()}];
    const answers = {
        load_settings: () => settings, open_shortcut: () => settings.openShortcut, ocr_engine: () => 'vision',
        title_engine: () => false, load_state: () => '', take_clips: () => inbox.splice(0), ready: () => null,
        save_state: () => null,
    };
    const timers = new Map();
    let next = 1;
    const native = {
        log: () => {},
        uuid: () => randomUUID(),
        sha256: bytes => createHash('sha256').update(Buffer.from(bytes)).digest('hex'),
        redraw: () => {},
        timer: (fn, ms, repeats) => {
            const id = next++;
            timers.set(id, (repeats ? setInterval : setTimeout)(fn, ms));
            return id;
        },
        clearTimer: id => { clearTimeout(timers.get(id)); clearInterval(timers.get(id)); timers.delete(id); },
        invoke: (command, json, resolve, reject) => {
            called.push(command);
            const answer = answers[command];
            setImmediate(() => answer ? resolve(JSON.stringify(answer(JSON.parse(json)))) : reject(`unknown ${command}`));
        },
    };
    // JavaScriptCore without a page: the language's own globals only, plus what Swift sets.
    const context = vm.createContext({__native: native});
    vm.runInContext(build('jsc'), context);
    const host = context.PastilleBundle.PastilleHost;
    host.start();
    for (let i = 0; i < 100 && !called.includes('ready'); i++) await new Promise(r => setTimeout(r, 10));
    assert.ok(called.includes('ready'), called.join(','));
    const view = JSON.parse(host.view());
    assert.equal(view.actionsKeys, '⌘K');
    assert.deepEqual(view.rows.filter(r => r.type === 'item').map(r => r.title), ['from the Mac']);
    for (const t of timers.values()) { clearTimeout(t); clearInterval(t); }
});

test('the GNOME Shell bundle is one function whose own variables stand for the browser globals', () => {
    const code = build('gjs');
    assert.match(code, /^export function createEngine\(sandbox\) \{$/m);
    assert.match(code, /^const globalThis = sandbox;$/m);
    for (const name of ['__native', 'navigator', 'setTimeout', 'queueMicrotask', 'crypto', 'URL', 'console'])
        assert.match(code, new RegExp(`\\b${name} = sandbox\\.${name}\\b`), name);
    assert.match(code, /return PastilleBundle\.PastilleHost;\s*\}\s*$/);
    assert.doesNotMatch(code, /@tauri-apps/);
});
