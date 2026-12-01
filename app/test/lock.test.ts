import {test} from 'node:test';
import assert from 'node:assert/strict';

import {LOCK_AFTER_MINUTES, locksNow} from '../src/lock.ts';
import {DEFAULT_SETTINGS, normalizeSettings} from '../src/settings.ts';

const MINUTE = 60_000;
const settings = (lockAfterMinutes: number) => ({...DEFAULT_SETTINGS, lockAfterMinutes});

test('lock: off by default, and only the choices offered are kept', () => {
    assert.equal(DEFAULT_SETTINGS.lockAfterMinutes, 0);
    assert.deepEqual(LOCK_AFTER_MINUTES, [0, 1, 5, 15, 60]);
    assert.equal(normalizeSettings({lockAfterMinutes: 15}).lockAfterMinutes, 15);
    assert.equal(normalizeSettings({lockAfterMinutes: 7}).lockAfterMinutes, 0);
    assert.equal(normalizeSettings({lockAfterMinutes: '5'}).lockAfterMinutes, 0);
});

test('lock: the palette locks once it was left unused for the time chosen', () => {
    const lastUsed = 100 * MINUTE;
    assert.equal(locksNow(settings(5), lastUsed, lastUsed + 4 * MINUTE), false);
    assert.equal(locksNow(settings(5), lastUsed, lastUsed + 5 * MINUTE), true);
    assert.equal(locksNow(settings(0), lastUsed, lastUsed + 600 * MINUTE), false, 'off: never');
});

test('lock: the first opening after Pastille starts asks too', () => {
    assert.equal(locksNow(settings(60), null, 5 * MINUTE), true);
    assert.equal(locksNow(settings(0), null, 5 * MINUTE), false);
});
