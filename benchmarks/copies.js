// SPDX-License-Identifier: MIT
// The benchmark's copies: the same ones, in the same order, on every machine (a seeded generator, no
// personal data). It evaluates to a function of the count, as calibration.js evaluates to a time, so
// that Node (corpus.mjs), JavaScriptCore (the Mac's tests) and GJS (GNOME's) all read the same file.
// Each copy is {kind: 'text', text} or, every hundredth, {kind: 'image', seed}.
(() => {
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

    let random = generator(20261130);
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

    return count => {
        random = generator(20261130);
        return Array.from({length: count}, (_, i) => (i % 100 === 99 ? {kind: 'image', seed: i} : {kind: 'text', text: textAt(i)}));
    };
})();
