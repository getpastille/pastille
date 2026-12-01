// SPDX-License-Identifier: MIT
// The lock: once the palette was left unused for the time chosen in the settings, it shows nothing
// until the system says the person at the keyboard is the one of the session (Touch ID or the
// password on a Mac). Off by default.

import type {Settings} from './types';

/** The choices offered, in minutes without using the palette; 0 never locks. */
export const LOCK_AFTER_MINUTES = [0, 1, 5, 15, 60] as const;

const MINUTE_MS = 60_000;

/** Whether an opening now must ask first; `lastUsed` is null before the first use since Pastille started. */
export function locksNow(settings: Settings, lastUsed: number | null, now: number): boolean {
    if (settings.lockAfterMinutes === 0) return false;
    return lastUsed === null || now - lastUsed >= settings.lockAfterMinutes * MINUTE_MS;
}
