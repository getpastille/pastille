// SPDX-License-Identifier: MIT
// A fixed piece of work (normalising and searching text), timed to know how fast this machine runs
// JavaScript compared with the reference machine of the budgets (a MacBook Air M1). The budget tests
// run it in the same engine as what they time: JavaScriptCore on macOS, Node for the script.
// It evaluates to the median of seven runs, in milliseconds.
(() => {
    const work = () => {
        const words = [];
        for (let i = 0; i < 20000; i++) words.push(`copie numéro ${i} texte moyen ${i % 97}`.normalize('NFD').toLowerCase());
        let hits = 0;
        for (let r = 0; r < 20; r++) for (const w of words) if (w.includes(`${r}7`)) hits++;
        return hits;
    };
    work();
    const times = [];
    for (let run = 0; run < 7; run++) {
        const start = Date.now();
        work();
        times.push(Date.now() - start);
    }
    return times.sort((a, b) => a - b)[3];
})();
