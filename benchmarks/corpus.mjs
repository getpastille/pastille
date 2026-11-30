// SPDX-License-Identifier: MIT
// Writes the benchmark's corpus: the same 10,000 copies, in the same order, on every run (a seeded
// generator, no personal data). One JSON line per copy: {"kind":"text","text":…} or {"kind":"image","seed":n}.
//   node benchmarks/corpus.mjs [count] > benchmarks/out/corpus.jsonl

const count = Number(process.argv[2] ?? 10_000);
if (!Number.isInteger(count) || count < 1) throw new Error('usage: corpus.mjs [count]');

/** Mulberry32: small, fast, and the same numbers on every machine. */
function generator(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
}

const random = generator(20261130);
const pick = list => list[Math.floor(random() * list.length)];
const WORDS = ('invoice meeting train ticket address recipe deploy branch review draft budget client project ' +
    'holiday report contract schedule password reset order delivery refund screenshot design palette ' +
    'colour font layout feedback release notes server cluster backup restore query table index').split(' ');
const sentence = n => Array.from({length: n}, () => pick(WORDS)).join(' ');
const hex = () => Math.floor(random() * 0xffffff).toString(16).padStart(6, '0');

/** Each copy carries its number, so that no app merges two copies as duplicates. */
const MAKERS = [
    [30, i => `${sentence(6)} (${i})`],
    [15, i => `${sentence(40)}. ${sentence(30)}. Ref ${i}.`],
    [15, i => `https://example.org/${pick(WORDS)}/${i}?ref=${pick(WORDS)}`],
    [10, i => `git checkout -b feature/${pick(WORDS)}-${i} && npm test -- --grep "${pick(WORDS)}"`],
    [10, i => `function ${pick(WORDS)}${i}(input) {\n    const ${pick(WORDS)} = input.map(x => x * ${i % 97});\n    return ${pick(WORDS)};\n}`],
    [8, i => `${pick(WORDS)}.${i}@example.com`],
    [5, i => `#${hex()}`.concat(i % 2 ? '' : ` /* ${i} */`)],
    [5, i => JSON.stringify({id: i, name: sentence(2), tags: [pick(WORDS), pick(WORDS)], active: random() > 0.5})],
    [2, i => `${sentence(400)} (${i})`],
];
const total = MAKERS.reduce((sum, [weight]) => sum + weight, 0);

function textAt(i) {
    let roll = random() * total;
    for (const [weight, make] of MAKERS) {
        roll -= weight;
        if (roll < 0) return make(i);
    }
    return MAKERS[0][1](i);
}

const lines = Array.from({length: count}, (_, i) =>
    JSON.stringify(i % 100 === 99 ? {kind: 'image', seed: i} : {kind: 'text', text: textAt(i)}));
process.stdout.write(`${lines.join('\n')}\n`);
