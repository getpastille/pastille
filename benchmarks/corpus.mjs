// SPDX-License-Identifier: MIT
// Writes the benchmark's corpus: the same 10,000 copies, in the same order, on every run (copies.js).
// One JSON line per copy: {"kind":"text","text":…} or {"kind":"image","seed":n}.
//   node benchmarks/corpus.mjs [count] > benchmarks/out/corpus.jsonl
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';

const count = Number(process.argv[2] ?? 10_000);
if (!Number.isInteger(count) || count < 1) throw new Error('usage: corpus.mjs [count]');

const copies = runInThisContext(readFileSync(new URL('copies.js', import.meta.url), 'utf8'));
process.stdout.write(`${copies(count).map(copy => JSON.stringify(copy)).join('\n')}\n`);
