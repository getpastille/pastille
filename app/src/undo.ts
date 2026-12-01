// SPDX-License-Identifier: MIT
// What ⌘Z can bring back: the states before each deletion, the latest last. A deleted copy stays
// in memory only as long as it can be brought back, and the retention rules reach it there too.

/** How many deletions ⌘Z can walk back through. */
export const UNDO_DEPTH = 50;
/** How long a deletion can be undone; after that what it removed leaves memory. */
export const UNDO_KEEP_MS = 10 * 60_000;

interface UndoEntry<S> {
    readonly state: S;
    readonly at: number;
}

export type UndoStack<S> = readonly UndoEntry<S>[];

export const push = <S>(stack: UndoStack<S>, state: S, now: number): UndoStack<S> =>
    [...stack, {state, at: now}].slice(-UNDO_DEPTH);

/** The latest state and the stack without it; null when there is nothing to undo. */
export const pop = <S>(stack: UndoStack<S>): [S | null, UndoStack<S>] =>
    stack.length ? [stack[stack.length - 1].state, stack.slice(0, -1)] : [null, stack];

/** Drops what can no longer be undone, and applies `keep` (the retention rules) to the rest. */
export const expire = <S>(stack: UndoStack<S>, now: number, keep: (state: S) => S = s => s): UndoStack<S> =>
    stack.filter(e => now - e.at < UNDO_KEEP_MS).map(e => ({state: keep(e.state), at: e.at}));
