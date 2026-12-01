// SPDX-License-Identifier: MIT
// The verdict of the opening guard (opening-guard.mjs). Each side's opening is the median of its
// runs, not their p95: with a handful of runs a p95 is the slowest one, a single stall of the
// machine, while a slower opening moves every run. The tail stays checked by the absolute budgets
// (PaletteBudgetTests.swift, 75 ms at p95).

/** The pull request may be this much slower than main before the guard fails. */
export const LIMIT = 0.1;

const median = values => {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** The lines `opening-guard <pr|main> <ms>` of a benchmark's output, by side, in order. */
export function openings(log) {
    const found = {pr: [], main: []};
    for (const [, side, ms] of log.matchAll(/^(?:# )?opening-guard (pr|main) ([\d.]+)$/gm)) found[side].push(Number(ms));
    return found;
}

/** @param {{pr: number[], main: number[]}} runs  each side's openings, in ms */
export function judge(runs) {
    for (const side of ['pr', 'main'])
        if (runs[side].length === 0) throw new Error(`${side}: no opening measured`);
    const pr = median(runs.pr);
    const main = median(runs.main);
    return {pr, main, ratio: pr / main, slower: pr > main * (1 + LIMIT)};
}
