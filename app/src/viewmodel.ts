// SPDX-License-Identifier: MIT
// Everything the palette shows, as plain data: what the web interface draws with the DOM
// (view.ts) and the native macOS palette draws with AppKit. No DOM here.

import {describeFilters} from '@clipdeck/core/query';
import {recognize} from '@clipdeck/core/recognize';

import {actionRows, boardRows} from './choices';
import {MOD, type Palette} from './controller';
import type {Entry} from './entries';
import {TIPS, plural, type Words} from './i18n';
import {ago, rowDetail, rowTitle, sectionTitle} from './rowtext';
import type {Item, Tab} from './types';

export const SAVED_MARK = '⌕ ';
const TABS: Tab[] = ['history', 'boards'];

/** One line of the list. `index` is the entry's place, which the keyboard and clicks use. */
export type ViewRow =
    | {type: 'section', title: string}
    | {type: 'item', index: number, id: string, title: string, detail: string, kind: string, mono: boolean,
        focused: boolean, marked: boolean, nested: boolean, imagePath?: string, swatch?: string, number?: string}
    | {type: 'group', index: number, id: string, title: string, detail: string, open: boolean,
        focused: boolean, marked: boolean, number?: string};

export type ViewOverlay =
    | {kind: 'actions' | 'boards', title: string, placeholder: string, query: string, index: number,
        choices: Array<{label: string, keys: string}>}
    | {kind: 'preview', title: string, keys: string, text?: string, imagePath?: string, files?: string[], swatch?: string}
    | {kind: 'edit', title: string, hint: string, text: string}
    | {kind: 'access', title: string, text: string, open: string, copy: string, waiting: string}
    | {kind: 'settings'};

export interface ViewModel {
    lang: string;
    query: string;
    placeholder: string;
    chips: Array<{token: string, type: string, without: string}>;
    tab: Tab;
    tabs: Array<{id: Tab, label: string}>;
    board: null | {
        boards: Array<{id: string, label: string}>, active: string, newLabel: string,
        keys: string, saved: string | null, snippetPlaceholder: string,
    };
    rows: ViewRow[];
    empty: null | {title: string, text: string};
    status: string;
    flash: boolean;
    actionsKeys: string;
    actionsLabel: string;
    overlay: ViewOverlay | null;
}

/** What an empty list says, by tab and search. */
export function emptyMessage(p: Palette): {title: string, text: string} {
    const w = p.w;
    const saved = p.v.tab === 'boards' ? p.store.activeBoard.query : undefined;
    if (p.v.query.trim()) return {title: w('empty.search'), text: w('empty.searchText', {q: p.v.query})};
    if (p.v.tab === 'history') return {title: w('empty.history'), text: w('empty.historyText')};
    if (typeof saved === 'string') return {title: w('empty.saved'), text: w('empty.savedText', {q: saved})};
    return {title: w('empty.board'), text: w('empty.boardText', {key: `${MOD}T`})};
}

/** One line, the most useful thing to say now: a confirmation, the selection, what was protected, or a tip. */
export function statusText(p: Palette): string {
    const w = p.w;
    const {v} = p;
    if (v.flash) return v.flash;
    if (v.marks.ids.size) return w('status.marked', {n: v.marks.ids.size});
    if (p.paused) return w('status.paused', {time: p.pausedUntilText()});
    if (v.ignored.day === new Date().toDateString()) {
        if (v.ignored.secret) return plural(w, 'status.ignored', v.ignored.secret);
        if (v.ignored.excluded) return plural(w, 'status.excluded', v.ignored.excluded);
    }
    const tip = w(TIPS[v.tip % TIPS.length], {mod: MOD});
    return w('status.tip', {tip});
}

/** The words of a burst's row: how many copies, from which app, when. */
export function burstWords(entry: Extract<Entry, {type: 'group'}>, w: Words): {title: string, detail: string} {
    const latest = entry.items[0];
    return {
        title: w('burst', {n: entry.items.length}),
        detail: [entry.appName && w('burst.from', {app: entry.appName}), ago(latest.createdAt, w)].filter(Boolean).join(' · '),
    };
}

export const numberKey = (index: number): string | undefined => index < 9 ? `${MOD}${index + 1}` : undefined;

function rows(p: Palette): ViewRow[] {
    const out: ViewRow[] = [];
    let index = 0;
    for (const section of p.sections) {
        const title = sectionTitle(section, p.w);
        if (title) out.push({type: 'section', title});
        for (const entry of section.entries) {
            const at = index++;
            const focused = at === p.v.focus;
            if (entry.type === 'group') {
                out.push({type: 'group', index: at, id: entry.id, ...burstWords(entry, p.w), open: entry.open, focused,
                    marked: entry.items.every(i => p.v.marks.ids.has(i.id)), number: numberKey(at)});
            } else {
                out.push(itemRow(p, entry.item, at, focused, Boolean(entry.inGroup)));
            }
        }
    }
    return out;
}

function itemRow(p: Palette, item: Item, index: number, focused: boolean, nested: boolean): ViewRow {
    const seen = recognize(item);
    return {
        type: 'item', index, id: item.id, kind: item.kind, mono: item.kind === 'code', focused, nested,
        marked: p.v.marks.ids.has(item.id),
        title: rowTitle(item, p.settings, p.w), detail: rowDetail(item, p.settings, p.w),
        ...(item.imagePath ? {imagePath: item.imagePath} : {}),
        ...(seen.swatch ? {swatch: seen.swatch} : {}),
        ...(numberKey(index) ? {number: numberKey(index)} : {}),
    };
}

function board(p: Palette): ViewModel['board'] {
    if (p.v.tab !== 'boards') return null;
    const w = p.w;
    const active = p.store.activeBoard;
    return {
        boards: p.store.state.boards.map(b => ({id: b.id, label: (typeof b.query === 'string' ? SAVED_MARK : '') + p.boardName(b)})),
        active: active.id,
        newLabel: w('board.newOption'),
        keys: p.store.state.boards.length > 1 ? '← →' : '',
        saved: typeof active.query === 'string' ? w('board.saved', {q: active.query}) : null,
        snippetPlaceholder: w('board.snippet'),
    };
}

function overlay(p: Palette): ViewOverlay | null {
    const w = p.w;
    const {v} = p;
    switch (v.overlay) {
    case 'actions':
        return {kind: 'actions', title: w('actions.title'), placeholder: w('actions.filter'), query: v.overlayQuery,
            index: v.overlayIndex, choices: actionRows(p).map(({label, keys}) => ({label, keys}))};
    case 'boards':
        return {kind: 'boards', title: v.boardGoto ? w('boards.gotoTitle') : w('boards.title'),
            placeholder: v.boardGoto ? w('boards.gotoFilter') : w('boards.new'), query: v.overlayQuery,
            index: v.overlayIndex, choices: boardRows(p).map(({label, keys}) => ({label, keys}))};
    case 'preview': {
        const item = v.subject;
        const seen = item ? recognize(item) : {};
        return {kind: 'preview', title: w('preview.title'), keys: `${MOD}Y`,
            ...(item?.kind === 'image' && item.imagePath ? {imagePath: item.imagePath}
                : item?.kind === 'file' ? {files: item.files ?? []} : item ? {text: item.text} : {}),
            ...(seen.swatch ? {swatch: seen.swatch} : {})};
    }
    case 'edit':
        return {kind: 'edit', title: w('edit.title'), hint: w('edit.hint', {mod: MOD}), text: v.overlayQuery};
    case 'access':
        return {kind: 'access', title: w('access.title'), text: w('access.text'), open: w('access.open'),
            copy: w('access.copy'), waiting: w('access.waiting')};
    case 'settings':
        return {kind: 'settings'};
    default:
        return null;
    }
}

/** The whole palette, after `p.refresh()`. */
export function viewModel(p: Palette): ViewModel {
    const w = p.w;
    return {
        lang: p.settings.lang,
        query: p.v.query,
        placeholder: w('search.placeholder'),
        chips: describeFilters(p.v.query).map(c => ({token: c.token, type: c.type, without: c.without})),
        tab: p.v.tab,
        tabs: TABS.map(id => ({id, label: w(`tab.${id}`)})),
        board: board(p),
        rows: rows(p),
        empty: p.entries.length ? null : emptyMessage(p),
        status: statusText(p),
        flash: Boolean(p.v.flash),
        actionsKeys: `${MOD}K`,
        actionsLabel: w('footer.actions'),
        overlay: overlay(p),
    };
}
