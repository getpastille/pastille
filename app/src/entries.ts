// SPDX-License-Identifier: MIT
// What the list shows, in order: sections and copies, one row each. Pure: no DOM, no IPC.

import {dayKey, rankByUse} from '@clipdeck/core/search';
import {findItems} from '@clipdeck/core/query';

import type {Item} from './types';

export type Entry = {type: 'item', item: Item};

export interface Section {
    key: 'kept' | 'today' | 'yesterday' | 'older' | 'results' | 'plain';
    count: number;
    entries: Entry[];
}

export interface Query {
    text: string;
    now?: number;
}

const asEntries = (items: Item[]): Entry[] => items.map((item): Entry => ({type: 'item', item}));

/**
 * History: kept copies first, then one section per day, each copy on its own row (with its source
 * and its ⌘ number). A search shows one list,
 * the copies used most and most lately first.
 */
export function historySections(items: Item[], q: Query): Section[] {
    const now = q.now ?? Date.now();
    if (q.text.trim()) {
        const found = rankByUse(findItems(items, q.text, now), now);
        return found.length ? [{key: 'results', count: found.length, entries: asEntries(found)}] : [];
    }
    const kept = items.filter(i => i.starred);
    const rest = items.filter(i => !i.starred);
    const sections: Section[] = kept.length ? [{key: 'kept', count: kept.length, entries: asEntries(kept)}] : [];
    for (const key of ['today', 'yesterday', 'older'] as const) {
        const day = rest.filter(i => dayKey(i.createdAt, now) === key);
        if (day.length)
            sections.push({key, count: day.length, entries: asEntries(day)});
    }
    return sections;
}

/** A plain list: one board, filtered by what is typed. */
export function plainSection(items: Item[], text: string, now = Date.now()): Section[] {
    const found = findItems(items, text, now);
    return found.length ? [{key: 'plain', count: found.length, entries: asEntries(found)}] : [];
}

export const flatten = (sections: Section[]): Entry[] => sections.flatMap(s => s.entries);

/** The copy an entry stands for, as a list (none for no entry). */
export const itemsOf = (entry: Entry | undefined): Item[] => entry ? [entry.item] : [];
