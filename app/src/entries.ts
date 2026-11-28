// SPDX-License-Identifier: MIT
// What the list shows, in order: sections, single copies and bursts. Pure: no DOM, no IPC.

import {dayKey, rankByUse} from '@clipdeck/core/search';
import {findItems} from '@clipdeck/core/query';
import {groupBursts} from '@clipdeck/core/bursts';

import type {Item} from './types';

export type Entry =
    | {type: 'item', item: Item, inGroup?: string}
    | {type: 'group', id: string, items: Item[], appName: string, open: boolean};

export interface Section {
    key: 'kept' | 'today' | 'yesterday' | 'older' | 'results' | 'plain';
    count: number;
    entries: Entry[];
}

export interface Query {
    text: string;
    unfolded: ReadonlySet<string>;
    now?: number;
}

function withBursts(items: Item[], unfolded: ReadonlySet<string>): Entry[] {
    return groupBursts(items).flatMap((e): Entry[] => {
        if (e.type === 'item')
            return [{type: 'item', item: e.item}];
        const open = unfolded.has(e.id);
        const group: Entry = {type: 'group', id: e.id, items: e.items, appName: e.app?.name ?? '', open};
        return open ? [group, ...e.items.map((item): Entry => ({type: 'item', item, inGroup: e.id}))] : [group];
    });
}

const asEntries = (items: Item[]): Entry[] => items.map((item): Entry => ({type: 'item', item}));

/**
 * History: kept copies first, then one section per day; bursts fold. A search shows one list,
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
            sections.push({key, count: day.length, entries: withBursts(day, q.unfolded)});
    }
    return sections;
}

/** A plain list: one board, filtered by what is typed. */
export function plainSection(items: Item[], text: string, now = Date.now()): Section[] {
    const found = findItems(items, text, now);
    return found.length ? [{key: 'plain', count: found.length, entries: asEntries(found)}] : [];
}

export const flatten = (sections: Section[]): Entry[] => sections.flatMap(s => s.entries);

/** The copies an entry stands for: itself, or every copy of a burst. */
export const itemsOf = (entry: Entry | undefined): Item[] =>
    !entry ? [] : entry.type === 'item' ? [entry.item] : entry.items;
