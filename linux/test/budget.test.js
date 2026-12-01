// SPDX-License-Identifier: MIT
// The typing budget of Pastille 1.0 on GNOME (benchmarks/README.md, "Budgets"): with 10,000 copies,
// a key typed in the search shows its rows within 50 ms at p95, in GJS as GNOME Shell runs the
// palette. Run by linux/test/run.sh.
//   gjs -m linux/test/budget.test.js <engine.js>

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import System from 'system';

import {makeSandbox} from '../lib/sandbox.js';

const [enginePath] = ARGV;
if (!enginePath) throw new Error('usage: budget.test.js <engine.js>');
const {createEngine} = await import(Gio.File.new_for_path(enginePath).get_uri());
const repo = GLib.path_get_dirname(GLib.path_get_dirname(GLib.path_get_dirname(Gio.File.new_for_uri(import.meta.url).get_path())));

const COPIES = 10_000;
const TYPING_BUDGET_MS = 50;
const RUNS = 20;
/**
 * benchmarks/calibration.js in GJS on the reference machine (a MacBook Air M1, Ubuntu 24.04 in
 * OrbStack): a slower machine, a CI runner, gets as much more time as that work takes it.
 */
const REFERENCE_CALIBRATION_MS = 32;
const calibrationScript = new TextDecoder().decode(GLib.file_get_contents(`${repo}/benchmarks/calibration.js`)[1]);
// biome-ignore lint/security/noGlobalEval: the repository's own calibration, run in the engine this test times.
const calibration = globalThis.eval(calibrationScript);
const scale = Math.max(1, calibration / REFERENCE_CALIBRATION_MS);

let failures = 0;
const check = (name, ok, detail = '') => {
    print(`${ok ? 'ok' : 'not ok'} - ${name}${ok || !detail ? '' : `: ${detail}`}`);
    if (!ok) failures++;
};

/** A history as a person's: words that come back, a few long copies, the app and the page each came from. */
function history() {
    let seed = 11;
    const next = () => {
        seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
        return seed / 2_147_483_648;
    };
    const words = ('invoice meeting train ticket address recipe deploy branch review draft budget client project ' +
        'holiday report contract schedule password reset order delivery refund screenshot design palette colour').split(' ');
    const pick = () => words[Math.floor(next() * words.length)];
    const apps = [{name: 'Firefox', bundle: 'firefox'}, {name: 'Files', bundle: 'org.gnome.Nautilus'},
        {name: 'Ptyxis', bundle: 'org.gnome.Ptyxis'}, {name: 'Text Editor', bundle: 'org.gnome.TextEditor'}];
    const now = Date.now();
    const items = Array.from({length: COPIES}, (_, i) => ({
        id: `c${i}`, kind: 'text', hash: `h${i}`, createdAt: now - i * 60_000, app: apps[i % apps.length],
        text: `${Array.from({length: 4 + Math.floor(next() * (next() > 0.95 ? 400 : 40))}, pick).join(' ')} ${i}`,
        ...(i % apps.length === 0 ? {source: {title: `${pick()} ${pick()} - Example`}} : {}),
    }));
    return JSON.stringify({items, boards: [{id: 'favoris', name: 'Favoris', items: []}]});
}

const settings = {lang: 'en', openShortcut: 'Ctrl+P', keepDays: 0, cleanLinks: true, rejoinPdf: true, tidyAi: true,
    hideSecrets: true, excludedApps: [], openAtLogin: true, pausedUntil: 0};
const saved = history();
let ready = false;
const answers = {
    load_settings: () => settings,
    open_shortcut: () => settings.openShortcut,
    ocr_engine: () => 'none',
    load_state: () => saved,
    save_state: () => null,
    take_clips: () => [],
    ready: () => { ready = true; return null; },
    accessibility_status: () => true,
    target_app: () => null,
    hide_window: () => null,
    tray_state: () => null,
};
const {sandbox, dispose} = makeSandbox({
    invoke: async command => {
        const answer = answers[command];
        if (!answer) throw new Error(`fake backend: unknown command ${command}`);
        return answer();
    },
    redraw: () => {},
    log: () => {},
});
const host = createEngine(sandbox);
const loop = GLib.MainLoop.new(null, false);
const wait = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { resolve(); return GLib.SOURCE_REMOVE; }));

/** What one key costs: the search, then the rows on screen. */
async function typingP95(query) {
    const samples = [];
    for (let run = 0; run < RUNS; run++) {
        // The query changes at every key, as it does for a person: nothing is remembered from the run before.
        const typed = run % 2 === 0 ? query : `${query} `;
        const start = GLib.get_monotonic_time();
        host.setQuery(typed);
        host.view(0, 60);
        samples.push((GLib.get_monotonic_time() - start) / 1000);
        await wait(5);
    }
    return samples.sort((a, b) => a - b)[Math.round((RUNS - 1) * 0.95)];
}

const run = async () => {
    host.start();
    for (let i = 0; i < 500 && !ready; i++) await wait(10);
    check('the palette starts with 10,000 copies', JSON.parse(host.view(0, 1)).rowCount >= COPIES);
    await wait(300);
    let slowest = 0;
    for (const query of ['m', 'me', 'mee', 'meeting', 'meetng', 'git checkout', 'firefox', 'example invoice']) {
        const took = await typingP95(query);
        slowest = Math.max(slowest, took);
        check(`typing "${query}" in 10,000 copies within ${(TYPING_BUDGET_MS * scale).toFixed(0)} ms at p95`,
            took <= TYPING_BUDGET_MS * scale, `${took.toFixed(1)} ms`);
    }
    print(`# calibration ${calibration} ms (x${scale.toFixed(1)}), slowest typing ${slowest.toFixed(1)} ms at p95`);
};

run().catch(e => { check('no exception', false, e?.stack ?? String(e)); }).finally(() => {
    dispose();
    loop.quit();
});
await loop.runAsync();
print(failures ? `# ${failures} failed` : '# all passed');
System.exit(failures ? 1 : 0);
