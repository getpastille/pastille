// SPDX-License-Identifier: GPL-2.0-or-later
// What the history forgets on its own: old copies and secrets. Kept (starred) items stay.

import {looksSecret} from './secrets.js';

const DAY_MS = 86_400_000;
export const SECRET_TTL_MS = 3_600_000;

/**
 * @param {{items: object[]}} state
 * @param {{now: number, keepDays: number, hideSecrets: boolean}} rules keepDays 0 keeps everything
 */
export function prune(state, {now, keepDays, hideSecrets}) {
    const oldest = keepDays > 0 ? now - keepDays * DAY_MS : -Infinity;
    const items = state.items.filter(item => item.starred || (
        item.createdAt >= oldest &&
        !(hideSecrets && looksSecret(item.text) && item.createdAt < now - SECRET_TTL_MS)));
    return items.length === state.items.length ? state : {...state, items};
}
