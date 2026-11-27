// SPDX-License-Identifier: GPL-2.0-or-later
// Multiple selection in the list: picked ids plus the anchor a ⇧ range starts from. Never mutated.

export interface Marks {
    readonly ids: ReadonlySet<string>;
    readonly anchor: number | null;
}

export const NO_MARKS: Marks = {ids: new Set(), anchor: null};

/** Adds or removes one item, which becomes the anchor of the next range. */
export function toggle(marks: Marks, id: string, index: number): Marks {
    const ids = new Set(marks.ids);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    return {ids, anchor: index};
}

/** Marks every item between the anchor (or `from`) and `to`, both included. */
export function extend(marks: Marks, shown: readonly string[], from: number, to: number): Marks {
    const anchor = marks.anchor ?? from;
    const [lo, hi] = anchor < to ? [anchor, to] : [to, anchor];
    return {ids: new Set(shown.slice(lo, hi + 1)), anchor};
}

/** Marks every shown item; when all are marked already, clears the selection. */
export function selectAll(marks: Marks, shown: readonly string[]): Marks {
    const every = shown.length > 0 && shown.every(id => marks.ids.has(id));
    return every ? NO_MARKS : {ids: new Set(shown), anchor: null};
}

/** Keeps only the marks still on screen (after a search, a deletion or a tab change). */
export function keepShown(marks: Marks, shown: readonly string[]): Marks {
    const visible = shown.filter(id => marks.ids.has(id));
    return visible.length === marks.ids.size ? marks : {ids: new Set(visible), anchor: null};
}

/** What an action applies to: the marked items, or else the focused one. */
export function targets<T extends {id: string}>(marks: Marks, shown: readonly T[], focused: number): T[] {
    if (marks.ids.size)
        return shown.filter(item => marks.ids.has(item.id));
    return shown[focused] ? [shown[focused]] : [];
}
