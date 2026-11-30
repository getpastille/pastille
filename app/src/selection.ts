// SPDX-License-Identifier: MIT
// Multiple selection in the list: picked ids plus the anchor a ⇧ range starts from. Never mutated.

export interface Marks {
    /** In the order they were picked. */
    readonly ids: ReadonlySet<string>;
    readonly anchor: number | null;
    /** Picked as a range (⇧, select all) rather than one by one: their order is the order they were copied in. */
    readonly range: boolean;
}

export const NO_MARKS: Marks = {ids: new Set(), anchor: null, range: false};

/** Adds or removes one item, which becomes the anchor of the next range. */
export function toggle(marks: Marks, id: string, index: number): Marks {
    const ids = new Set(marks.ids);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    return {ids, anchor: index, range: marks.range && ids.size > 0};
}

/** Marks every item between the anchor (or `from`) and `to`, both included. */
export function extend(marks: Marks, shown: readonly string[], from: number, to: number): Marks {
    const anchor = marks.anchor ?? from;
    const [lo, hi] = anchor < to ? [anchor, to] : [to, anchor];
    return {ids: new Set(shown.slice(lo, hi + 1)), anchor, range: true};
}

/** Marks every shown item; when all are marked already, clears the selection. */
export function selectAll(marks: Marks, shown: readonly string[]): Marks {
    const every = shown.length > 0 && shown.every(id => marks.ids.has(id));
    return every ? NO_MARKS : {ids: new Set(shown), anchor: null, range: true};
}

/** Keeps only the marks still on screen (after a search, a deletion or a tab change). */
export function keepShown(marks: Marks, shown: readonly string[]): Marks {
    const visible = shown.filter(id => marks.ids.has(id));
    return visible.length === marks.ids.size ? marks : {ids: new Set(visible), anchor: null, range: marks.range};
}

/** What an action applies to: the marked items, or else the focused one. */
export function targets<T extends {id: string}>(marks: Marks, shown: readonly T[], focused: number): T[] {
    if (marks.ids.size)
        return shown.filter(item => marks.ids.has(item.id));
    return shown[focused] ? [shown[focused]] : [];
}

/**
 * The marked copies in the order they are pasted one by one: the order they were picked in, or,
 * for a range, the order they were copied in (the oldest first, as a form is filled from its source).
 */
export function queueOrder<T extends {id: string; createdAt: number}>(marks: Marks, items: readonly T[]): T[] {
    const byId = new Map(items.map(item => [item.id, item]));
    const picked = [...marks.ids].map(id => byId.get(id)).filter((item): item is T => item !== undefined);
    return marks.range ? picked.sort((a, b) => a.createdAt - b.createdAt) : picked;
}
