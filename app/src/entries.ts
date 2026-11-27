// SPDX-License-Identifier: GPL-2.0-or-later
// What the list shows, in order: sections, single copies and bursts. Pure: no DOM, no IPC.

import {search, dayKey} from '@clipdeck/core/search';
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
    kind: string;
    unfolded: ReadonlySet<string>;
    now?: number;
}

const APP_TOKEN = /(?:^|\s)app:(\S+)/i;

/** Splits "app:safari invoice" into the app filter and the words to search. */
export function parseQuery(text: string): {app: string | null, words: string} {
    const match = APP_TOKEN.exec(text);
    return {app: match ? match[1].toLowerCase() : null, words: text.replace(APP_TOKEN, ' ').trim()};
}

function fromApp(item: Item, app: string): boolean {
    const name = item.app?.name.toLowerCase() ?? '';
    const bundle = item.app?.bundle.toLowerCase() ?? '';
    return name.replace(/\s+/g, '').includes(app) || bundle.endsWith(`.${app}`) || bundle === app;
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

/** History: kept copies first, then one section per day; bursts fold unless searching. */
export function historySections(items: Item[], q: Query): Section[] {
    const {app, words} = parseQuery(q.text);
    const found = search(items, words, q.kind).filter((i: Item) => !app || fromApp(i, app));
    if (q.text.trim())
        return found.length ? [{key: 'results', count: found.length, entries: found.map((item): Entry => ({type: 'item', item}))}] : [];
    const kept = found.filter(i => i.starred);
    const rest = found.filter(i => !i.starred);
    const sections: Section[] = kept.length
        ? [{key: 'kept', count: kept.length, entries: kept.map((item): Entry => ({type: 'item', item}))}]
        : [];
    for (const key of ['today', 'yesterday', 'older'] as const) {
        const day = rest.filter(i => dayKey(i.createdAt, q.now) === key);
        if (day.length)
            sections.push({key, count: day.length, entries: withBursts(day, q.unfolded)});
    }
    return sections;
}

/** A plain list: one board, or the stack. */
export function plainSection(items: Item[], text: string): Section[] {
    const {words} = parseQuery(text);
    const found: Item[] = search(items, words);
    return found.length ? [{key: 'plain', count: found.length, entries: found.map((item): Entry => ({type: 'item', item}))}] : [];
}

export const flatten = (sections: Section[]): Entry[] => sections.flatMap(s => s.entries);

/** The copies an entry stands for: itself, or every copy of a burst. */
export const itemsOf = (entry: Entry | undefined): Item[] =>
    !entry ? [] : entry.type === 'item' ? [entry.item] : entry.items;
