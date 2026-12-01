// SPDX-License-Identifier: MIT
// Fails when a pull request opens the palette more than 10 % slower than main, both measured on this
// machine in the same run: main is checked out beside the pull request at their merge base, each is
// built, and their openings are timed turn and turn about (ABBA), so that the machine's drift falls
// on both. Prints both series, then the verdict (guard.mjs).
//   node benchmarks/opening-guard.mjs macos|gnome [main ref, origin/main by default]
//   OPENING_GUARD_ROUNDS   runs of each side (5)
//   OPENING_GUARD_SLOW_MS  adds that much to each opening of the pull request: fails on purpose
//   SWIFT_FLAGS            more flags for swift build and swift test (a Mac without Xcode needs some)
import {execFileSync, spawnSync} from 'node:child_process';
import {copyFileSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

import {LIMIT, judge, openings} from './guard.mjs';

const [platform, ref = 'origin/main'] = process.argv.slice(2);
if (platform !== 'macos' && platform !== 'gnome') throw new Error('usage: opening-guard.mjs macos|gnome [main ref]');
const rounds = Number(process.env.OPENING_GUARD_ROUNDS ?? 5);
if (!Number.isInteger(rounds) || rounds < 1) throw new Error(`OPENING_GUARD_ROUNDS must be a whole number, not ${rounds}`);
const slowMs = process.env.OPENING_GUARD_SLOW_MS ?? '';
const swiftFlags = (process.env.SWIFT_FLAGS ?? '').split(/\s+/).filter(Boolean);
const BENCH = 'macos/Tests/PastilleTests/OpeningGuardBench.swift';

const root = resolve(import.meta.dirname, '..');
const run = (command, args, cwd, env = {}) =>
    execFileSync(command, args, {cwd, env: {...process.env, ...env}, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']});

/** Builds main's and the pull request's tests, then times each side `rounds` times, ABBA. */
function macos(main) {
    copyFileSync(join(root, BENCH), join(main, BENCH));
    for (const dir of [main, root]) {
        if (dir === main) run('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], dir);
        run('macos/scripts/bundle-engine.sh', [], dir);
        run('swift', ['build', '--build-tests', ...swiftFlags], join(dir, 'macos'));
    }
    let log = '';
    for (let round = 0; round < rounds; round++) {
        for (const side of round % 2 ? ['main', 'pr'] : ['pr', 'main']) {
            const env = {PASTILLE_OPENING_GUARD: side, PASTILLE_OPENING_DELAY_MS: side === 'pr' ? slowMs : ''};
            const out = run('swift', ['test', '--skip-build', '--no-parallel', '--filter', 'openingGuardBench', ...swiftFlags],
                join(side === 'pr' ? root : main, 'macos'), env);
            const line = out.split('\n').find(l => l.startsWith('opening-guard '));
            if (!line) throw new Error(`${side}: the bench printed no opening\n${out}`);
            console.log(line);
            log += `${line}\n`;
        }
    }
    return log;
}

/** One headless GNOME Shell with both extensions, timed ABBA inside it (linux/test/shell.sh). */
function gnome(main) {
    const result = spawnSync(join(root, 'scripts/linux-check.sh'), ['--shell'], {
        cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
        env: {...process.env, OPENING_GUARD_MAIN: main, OPENING_GUARD_ROUNDS: String(rounds), OPENING_GUARD_SLOW_MS: slowMs},
    });
    process.stdout.write(result.stdout);
    if (result.status !== 0) throw new Error(`the GNOME bench failed (exit ${result.status})`);
    return result.stdout;
}

const base = run('git', ['merge-base', 'HEAD', ref], root).trim();
const main = mkdtempSync(join(tmpdir(), 'pastille-main-'));
run('git', ['worktree', 'add', '--detach', '--quiet', main, base], root);
try {
    const runs = openings(platform === 'macos' ? macos(main) : gnome(main));
    const verdict = judge(runs);
    console.log(`pull request: ${runs.pr.join(', ')} ms`);
    console.log(`main ${base.slice(0, 7)}: ${runs.main.join(', ')} ms`);
    console.log(`median: pull request ${verdict.pr.toFixed(2)} ms, main ${verdict.main.toFixed(2)} ms, ` +
        `${((verdict.ratio - 1) * 100).toFixed(1)} % (limit +${LIMIT * 100} %)`);
    if (verdict.slower) {
        console.log(`not ok - the palette opens more than ${LIMIT * 100} % slower than on main`);
        process.exitCode = 1;
    } else console.log('ok - the palette opens as fast as on main');
} finally {
    run('git', ['worktree', 'remove', '--force', main], root);
}
