// SPDX-License-Identifier: GPL-2.0-or-later
// Copies made in a row from one app read as one thing: a burst.

const MIN_SIZE = 3;
const GAP_MS = 120_000;

/**
 * @param {Array<{id: string, createdAt: number, app?: {bundle?: string}}>} items newest first
 * @returns {Array<{type: 'item', item: object} | {type: 'group', id: string, app: object, items: object[]}>}
 */
export function groupBursts(items, {minSize = MIN_SIZE, gapMs = GAP_MS} = {}) {
    const out = [];
    let run = [];
    const flush = () => {
        if (run.length >= minSize)
            out.push({type: 'group', id: run[0].id, app: run[0].app, items: run});
        else
            run.forEach(item => out.push({type: 'item', item}));
        run = [];
    };
    for (const item of items) {
        const last = run[run.length - 1];
        const joins = last && item.app?.bundle && item.app.bundle === last.app?.bundle &&
            last.createdAt - item.createdAt <= gapMs;
        if (!joins)
            flush();
        run.push(item);
    }
    flush();
    return out;
}
