import {test} from 'node:test';
import assert from 'node:assert/strict';

import {command, type Context, type Press} from '../src/keys.ts';
import {words} from '../src/i18n.ts';
import {END_SHOWN_MS, PRELOAD_MS, QUEUE_IDLE_MS, PasteQueue, queueLabel, type QueueProgress} from '../src/queue.ts';
import {NO_MARKS, extend, queueOrder, selectAll, toggle} from '../src/selection.ts';

const ctx = (over: Partial<Context> = {}): Context => ({
    typingElsewhere: false, queryEmpty: true, queryTextSelected: false, queryAllSelected: false,
    hasMarks: false, overlay: null, overlayQueryEmpty: true, canUndo: false, canRedo: false, onBoards: false, ...over,
});
const press = (key: string, over: Partial<Press> = {}): Press => ({key, meta: false, ctrl: false, alt: false, shift: false, ...over});

// The history as the palette shows it: the latest copy on top.
const shown = [
    {id: 'adresse', createdAt: 4},
    {id: 'email', createdAt: 3},
    {id: 'prenom', createdAt: 2},
    {id: 'nom', createdAt: 1},
];
const ids = (items: Array<{id: string}>) => items.map(i => i.id);

test('keys: ⇧↵ pastes the selected copies one by one; with nothing selected it does nothing', () => {
    assert.deepEqual(command(press('Enter', {shift: true}), ctx({hasMarks: true})), {kind: 'pasteOneByOne'});
    assert.equal(command(press('Enter', {shift: true}), ctx()), null);
});

test('order: copies picked one by one come out in the order they were picked', () => {
    const marks = toggle(toggle(toggle(NO_MARKS, 'email', 1), 'nom', 3), 'adresse', 0);
    assert.deepEqual(ids(queueOrder(marks, shown)), ['email', 'nom', 'adresse']);
});

test('order: a range comes out in the order the copies were made, whichever way it was drawn', () => {
    const list = shown.map(i => i.id);
    assert.deepEqual(ids(queueOrder(extend(NO_MARKS, list, 0, 3), shown)), ['nom', 'prenom', 'email', 'adresse']);
    assert.deepEqual(ids(queueOrder(extend(NO_MARKS, list, 3, 0), shown)), ['nom', 'prenom', 'email', 'adresse']);
    assert.deepEqual(ids(queueOrder(selectAll(NO_MARKS, list), shown)), ['nom', 'prenom', 'email', 'adresse']);
});

test('order: a copy added to a range keeps the range in copy order', () => {
    const list = shown.map(i => i.id);
    const marks = toggle(extend(NO_MARKS, list, 0, 1), 'nom', 3);
    assert.deepEqual(ids(queueOrder(marks, shown)), ['nom', 'email', 'adresse']);
});

/**
 * A queue whose pastes, paste key and indicator are recorded, with a clock of its own. `pasted`
 * says how each copy went: "write" (written then pasted) or "loaded" (already on the clipboard).
 */
function harness() {
    const pasted: string[] = [];
    const preloaded: string[] = [];
    const armed: boolean[] = [];
    const shownProgress: Array<QueueProgress | null> = [];
    const timers = new Map<number, {fn: () => void, ms: number}>();
    let nextTimer = 1;
    let fail = false;
    const q = new PasteQueue<string>({
        paste: async item => {
            if (fail) throw new Error('paste failed');
            pasted.push(`write ${item}`);
        },
        pasteLoaded: async item => {
            if (fail) throw new Error('paste failed');
            pasted.push(`loaded ${item}`);
        },
        preload: async item => { preloaded.push(item); },
        arm: on => armed.push(on),
        show: progress => shownProgress.push(progress),
        setTimer: (fn, ms) => {
            const id = nextTimer++;
            timers.set(id, {fn, ms});
            return id;
        },
        clearTimer: id => { timers.delete(id as number); },
    });
    /** Runs the timers of that length, as that much time passing would. */
    const elapse = async (ms: number) => {
        for (const [id, t] of [...timers]) if (t.ms === ms) { timers.delete(id); t.fn(); }
        await new Promise(resolve => setImmediate(resolve));
    };
    return {q, pasted, preloaded, armed, shownProgress, timers, elapse, failNext: () => { fail = true; }};
}

test('queue: the first copy goes at once, each paste key sends the next, the last one ends it', async () => {
    const h = harness();
    await h.q.start(['Martin', 'Léa', 'lea@exemple.fr']);
    assert.deepEqual(h.pasted, ['write Martin']);
    assert.deepEqual(h.armed, [true]);
    assert.deepEqual(h.shownProgress.at(-1), {state: 'pasting', done: 1, total: 3});
    assert.equal(h.q.active, true);

    await h.elapse(PRELOAD_MS);
    await h.q.next();
    assert.deepEqual(h.shownProgress.at(-1), {state: 'pasting', done: 2, total: 3});
    await h.elapse(PRELOAD_MS);
    await h.q.next();
    assert.deepEqual(h.pasted, ['write Martin', 'loaded Léa', 'loaded lea@exemple.fr']);
    assert.equal(h.q.active, false);
    assert.deepEqual(h.armed, [true, false]);
    assert.deepEqual(h.shownProgress.at(-1), {state: 'ended', done: 3, total: 3, end: 'last'}, 'the end is said');
    await h.elapse(END_SHOWN_MS);
    assert.equal(h.shownProgress.at(-1), null, 'then the icon is alone again');
    assert.equal(h.timers.size, 0);
    assert.equal(await h.q.next(), false, 'a paste key after the end does nothing');
});

test('queue: the next copy waits on the clipboard, put there once the app has read the last one', async () => {
    const h = harness();
    await h.q.start(['a', 'b', 'c']);
    assert.deepEqual(h.preloaded, [], 'not at once: the app may not have read the first copy yet');
    await h.elapse(PRELOAD_MS);
    assert.deepEqual(h.preloaded, ['b']);
    await h.q.next();
    await h.elapse(PRELOAD_MS);
    assert.deepEqual(h.preloaded, ['b', 'c']);
    await h.q.next();
    await h.elapse(PRELOAD_MS);
    assert.deepEqual(h.preloaded, ['b', 'c'], 'nothing after the last');
});

test('queue: a paste key pressed before the next copy is on the clipboard writes it then pastes', async () => {
    const h = harness();
    await h.q.start(['a', 'b', 'c']);
    await h.q.next();
    assert.deepEqual(h.pasted, ['write a', 'write b']);
    await h.elapse(PRELOAD_MS);
    assert.deepEqual(h.preloaded, ['c']);
});

test('queue: two paste keys in a row send two different copies', async () => {
    const h = harness();
    await h.q.start(['a', 'b', 'c']);
    await Promise.all([h.q.next(), h.q.next()]);
    assert.deepEqual(h.pasted, ['write a', 'write b', 'write c']);
});

test('queue: a copy made meanwhile ends it, and the paste key is let go', async () => {
    const h = harness();
    await h.q.start(['a', 'b', 'c']);
    h.q.copied();
    assert.equal(h.q.active, false);
    assert.deepEqual(h.armed, [true, false]);
    assert.deepEqual(h.shownProgress.at(-1), {state: 'ended', done: 1, total: 3, end: 'copied'});
    assert.deepEqual([...h.timers.values()].map(t => t.ms), [END_SHOWN_MS], 'nothing is put on the clipboard over the new copy');
    await h.q.next();
    assert.deepEqual(h.pasted, ['write a']);
});

test('queue: two minutes without pasting end it; each paste starts the two minutes again', async () => {
    const h = harness();
    await h.q.start(['a', 'b', 'c']);
    await h.q.next();
    assert.equal([...h.timers.values()].filter(t => t.ms === QUEUE_IDLE_MS).length, 1, 'one idle timer at a time');
    await h.elapse(QUEUE_IDLE_MS);
    assert.equal(h.q.active, false);
    assert.deepEqual(h.armed, [true, false]);
    assert.deepEqual(h.shownProgress.at(-1), {state: 'ended', done: 2, total: 3, end: 'idle'});
});

test('queue: a failed paste ends it and says why', async () => {
    const h = harness();
    await h.q.start(['a', 'b', 'c']);
    h.failNext();
    await assert.rejects(h.q.next(), /paste failed/);
    assert.equal(h.q.active, false);
    assert.deepEqual(h.armed, [true, false]);
});

test('queue: a single copy is pasted, with no queue left behind', async () => {
    const h = harness();
    await h.q.start(['a']);
    assert.deepEqual(h.pasted, ['write a']);
    assert.deepEqual(h.armed, []);
    assert.equal(h.q.active, false);
    assert.equal(h.timers.size, 0);
});

test('queue: a new queue replaces the one in progress', async () => {
    const h = harness();
    await h.q.start(['a', 'b', 'c']);
    await h.q.start(['x', 'y']);
    await h.elapse(PRELOAD_MS);
    await h.q.next();
    assert.deepEqual(h.pasted, ['write a', 'write x', 'loaded y']);
    assert.equal(h.q.active, false);
});

test('queue: ten pastes in a row keep the order, whether each copy waited on the clipboard or not', async () => {
    const h = harness();
    const ten = Array.from({length: 10}, (_, i) => `field ${i + 1}`);
    await h.q.start(ten);
    for (let i = 1; i < 10; i++) {
        if (i % 2) await h.elapse(PRELOAD_MS);
        await h.q.next();
    }
    assert.deepEqual(h.pasted.map(p => p.replace(/^(write|loaded) /, '')), ten);
    assert.deepEqual(h.shownProgress.at(-1), {state: 'ended', done: 10, total: 10, end: 'last'});
});

test('order: ten copies picked one by one come out in the order they were picked', () => {
    const many = Array.from({length: 10}, (_, i) => ({id: `c${i}`, createdAt: i}));
    const picked = [7, 2, 9, 0, 4, 1, 8, 3, 6, 5];
    const marks = picked.reduce((m, i) => toggle(m, `c${i}`, i), NO_MARKS);
    assert.deepEqual(ids(queueOrder(marks, many)), picked.map(i => `c${i}`));
});

test('queue: a new queue started while the end is said shows its own count, not the old end', async () => {
    const h = harness();
    await h.q.start(['a', 'b']);
    await h.q.next();
    await h.q.start(['x', 'y']);
    await h.elapse(END_SHOWN_MS);
    assert.deepEqual(h.shownProgress.at(-1), {state: 'pasting', done: 1, total: 2});
});

test('queue: the menu bar says how far it is, then how it ended, in the language of the palette', () => {
    const en = words('en');
    const fr = words('fr');
    const at = (end: 'last' | 'copied' | 'idle'): QueueProgress => ({state: 'ended', done: 2, total: 5, end});
    assert.equal(queueLabel({state: 'pasting', done: 2, total: 5}, en), '2/5');
    assert.equal(queueLabel({state: 'ended', done: 5, total: 5, end: 'last'}, en), '5/5 ✓');
    assert.equal(queueLabel(at('copied'), en), '2/5 · stopped, new copy');
    assert.equal(queueLabel(at('idle'), en), '2/5 · stopped after 2 min');
    assert.equal(queueLabel(at('copied'), fr), '2/5 · arrêt, nouvelle copie');
    assert.equal(queueLabel(at('idle'), fr), '2/5 · arrêt après 2 min');
});
