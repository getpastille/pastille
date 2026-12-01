import {test} from 'node:test';
import assert from 'node:assert/strict';

import {HIGHLIGHT_LIMIT, highlight} from '../src/highlight.js';

/** Each coloured piece of `code`, as written, with its colour. */
const pieces = code => highlight(code).map(m => [code.slice(m.from, m.to), m.token]);

test('highlight colours keywords, strings, numbers and comments; names stay plain', () => {
    assert.deepEqual(pieces('const total = price * 2; // with tax'), [
        ['const', 'keyword'], ['2', 'number'], ['// with tax', 'comment'],
    ]);
    assert.deepEqual(pieces('def greet(name):\n    return f"hi {name}"  # say it'), [
        ['def', 'keyword'], ['return', 'keyword'], ['"hi {name}"', 'string'], ['# say it', 'comment'],
    ]);
    assert.deepEqual(pieces("SELECT id FROM users WHERE name = 'Ana' LIMIT 10"), [
        ['SELECT', 'keyword'], ['FROM', 'keyword'], ['WHERE', 'keyword'], ["'Ana'", 'string'], ['LIMIT', 'keyword'], ['10', 'number'],
    ]);
});

test('highlight keeps a keyword inside a string or a comment as a string or a comment', () => {
    assert.deepEqual(pieces('/* return early */ x = "if"'), [['/* return early */', 'comment'], ['"if"', 'string']]);
    assert.deepEqual(pieces('const s = "say \\"return\\"";'), [['const', 'keyword'], ['"say \\"return\\""', 'string']]);
});

test('highlight leaves a colour and a number inside a name alone', () => {
    assert.deepEqual(pieces('color: #ff8800; width: x2'), []);
});

test('highlight stops at its limit, so a huge copy costs no more than a long one', () => {
    const code = 'let a = 1;\n'.repeat(HIGHLIGHT_LIMIT);
    const marks = highlight(code);
    assert.ok(marks.length > 0);
    assert.ok(marks.every(m => m.to <= HIGHLIGHT_LIMIT));
});
