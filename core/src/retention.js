// SPDX-License-Identifier: MIT
// What the history forgets on its own: old copies, secrets after an hour, one-time codes after
// two minutes. Kept (starred) items stay.

import {looksOneTime, looksSecret} from './secrets.js';

const DAY_MS = 86_400_000;
export const SECRET_TTL_MS = 3_600_000;
export const ONE_TIME_TTL_MS = 120_000;

function expired(item, now, hideSecrets) {
    if (!hideSecrets)
        return false;
    if (looksOneTime(item.text))
        return item.createdAt < now - ONE_TIME_TTL_MS;
    return looksSecret(item.text) && item.createdAt < now - SECRET_TTL_MS;
}

/**
 * @param {{items: object[]}} state
 * @param {{now: number, keepDays: number, hideSecrets: boolean}} rules keepDays 0 keeps everything
 */
export function prune(state, {now, keepDays, hideSecrets}) {
    const oldest = keepDays > 0 ? now - keepDays * DAY_MS : -Infinity;
    const items = state.items.filter(item => item.starred ||
        (item.createdAt >= oldest && !expired(item, now, hideSecrets)));
    return items.length === state.items.length ? state : {...state, items};
}
