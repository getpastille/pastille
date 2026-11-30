// SPDX-License-Identifier: MIT
// Times the history search on the benchmark corpus (corpus.mjs): the first search, the first search
// with a typo, then each query p50 and p95 over 15 runs, each run on a new list so that nothing
// remembered from the previous run is reused.
//   node benchmarks/search.mjs benchmarks/out/corpus.jsonl

import {readFileSync} from 'node:fs';
import {findItems, forgetSearches} from '@pastille/core/query';
const lines = readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => JSON.parse(l));
const now = Date.now();
const items = lines.map((l, i) => l.kind === 'image'
  ? {id: `i${i}`, kind: 'image', text: '', ocrText: `Benchmark image ${i}`, hash: `h${i}`, createdAt: now - i * 60000}
  : {id: `t${i}`, kind: 'text', text: l.text, hash: `h${i}`, createdAt: now - i * 60000});
const ms = f => { const s = performance.now(); f(); return performance.now() - s; };
forgetSearches();
console.log(`first search after launch (builds the search texts): ${ms(() => findItems([...items], 'meeting', now)).toFixed(1)} ms`);
console.log(`first search with a typo (builds the vocabulary): ${ms(() => findItems([...items], 'meetng', now)).toFixed(1)} ms`);
for (const q of ['r', 're', 'rec', 'reci', 'recipe', 'recipee', 'index5123', 'git checkout feature', 'zzzz', 'contrct']) {
  const t = [];
  let n = 0;
  for (let k = 0; k < 15; k++) { const copy = [...items]; t.push(ms(() => { n = findItems(copy, q, now).length; })); }
  t.sort((a, b) => a - b);
  console.log(`${q.padEnd(22)} results ${String(n).padStart(5)}  p50 ${t[7].toFixed(2).padStart(7)} ms  p95 ${t[14].toFixed(2).padStart(7)} ms`);
}
