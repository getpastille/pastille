// SPDX-License-Identifier: MIT
// The secrets Pastille hides, and the look-alikes it must leave alone (secrets-corpus.js).
import {test} from 'node:test';
import assert from 'node:assert/strict';

import {looksSecret} from '../src/secrets.js';
import {NOT_SECRETS, SECRETS} from './secrets-corpus.js';

test('every secret of the corpus is hidden', () => {
    const missed = SECRETS.filter(([, text]) => !looksSecret(text)).map(([what]) => what);
    assert.deepEqual(missed, []);
});

test('no look-alike of the corpus is taken for a secret', () => {
    const wrong = NOT_SECRETS.filter(([, text]) => looksSecret(text)).map(([what]) => what);
    assert.deepEqual(wrong, []);
});
