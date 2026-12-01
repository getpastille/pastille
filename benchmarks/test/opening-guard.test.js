// The verdict of the opening guard (benchmarks/opening-guard.mjs): the pull request against main,
// measured on the same machine, turn and turn about.
import {test} from 'node:test';
import assert from 'node:assert/strict';

import {judge, openings} from '../guard.mjs';

test('a pull request 10 % slower than main or less passes', () => {
    const result = judge({pr: [15.2, 16.0, 15.6, 15.9, 16.4], main: [14.9, 15.1, 14.6, 15.3, 15.0]});
    assert.equal(result.slower, false);
    assert.equal(result.pr, 15.9);
    assert.equal(result.main, 15.0);
});

test('a pull request more than 10 % slower than main fails, whatever one stray run says', () => {
    const result = judge({pr: [18.1, 17.6, 9.0, 18.4, 17.9], main: [15.0, 15.2, 30.0, 14.8, 15.1]});
    assert.equal(result.slower, true);
    assert.equal(result.pr, 17.9);
    assert.equal(result.main, 15.1);
});

test('the openings of each side are read from the benchmark output, in the order they ran', () => {
    const log = [
        'something else',
        'opening-guard pr 15.20',
        '# opening-guard main 14.90',
        'opening-guard pr 16.00',
        'opening-guard main 15.10',
    ].join('\n');
    assert.deepEqual(openings(log), {pr: [15.2, 16.0], main: [14.9, 15.1]});
});

test('a side without a single opening is an error, not a pass', () => {
    assert.throws(() => judge({pr: [15], main: []}), /main: no opening measured/);
});
