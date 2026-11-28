// SPDX-License-Identifier: MIT
// The palette: one search field, the list, one status line. Everything else waits behind ⌘K.

import {convertFileSrc} from '@tauri-apps/api/core';
import {recognize} from '@clipdeck/core/recognize';
import {describeFilters} from '@clipdeck/core/query';

import {MOD, type Palette} from './controller';
import {h, icon} from './dom';
import type {Entry, Section} from './entries';
import {TIPS, plural, type Words} from './i18n';
import {renderOverlay} from './overlays';
import {hidePeek, showPeek} from './peek';
import {ago, rowDetail, rowTitle, sectionTitle} from './rowtext';
import type {Item, Kind, Tab} from './types';

const TABS: Tab[] = ['history', 'boards'];
const SAVED_MARK = '⌕ ';
export const NEW_BOARD = '__new__';

export const pretty = (accel: string) => accel
    .replace('CommandOrControl', MOD === '⌘' ? '⌘' : 'Ctrl')
    .replace(/Cmd\+?/, '⌘').replace(/Shift\+?/, '⇧').replace(/Alt\+?/, '⌥').replace(/Ctrl\+?/, MOD === '⌘' ? '⌃' : 'Ctrl+');

export function render(root: HTMLElement, p: Palette): void {
    const overlay = renderOverlay(p);
    root.replaceChildren(...[
        searchRow(p), filterChips(p), tabs(p), p.v.tab === 'boards' ? boardBar(p) : null,
        list(p), footer(p), overlay,
    ].filter((el): el is HTMLElement => el !== null));
    root.classList.toggle('covered', overlay !== null);
}

function searchRow(p: Palette): HTMLElement {
    const w = p.w;
    return h('div', {class: 'search-row'},
        h('label', {class: 'search'}, icon('search', 15),
            h('input', {id: 'q', type: 'search', 'aria-label': w('search.label'), placeholder: w('search.placeholder'),
                value: p.v.query, autocomplete: 'off', spellcheck: 'false',
                onInput: (e: Event) => p.setQuery((e.target as HTMLInputElement).value)})));
}

/** Each filter of the search, read back as a pastille; a click removes it. */
function filterChips(p: Palette): HTMLElement | null {
    const chips = describeFilters(p.v.query);
    if (!chips.length) return null;
    return h('div', {class: 'chips'}, ...chips.map(c =>
        h('button', {class: `chip ${c.type}`, tabindex: '-1', 'aria-label': p.w('chip.remove', {filter: c.token}),
            onClick: () => p.setQuery(c.without)}, c.token, h('span', {class: 'chip-x', 'aria-hidden': 'true'}, '×'))));
}

function tabs(p: Palette): HTMLElement {
    const w = p.w;
    return h('nav', {class: 'tabs', role: 'tablist', 'aria-label': w('tabs.label')}, ...TABS.map(t =>
        h('button', {role: 'tab', class: 'tab', 'aria-selected': String(p.v.tab === t), tabindex: '-1',
            onClick: () => p.setTab(t)}, w(`tab.${t}`))));
}

function boardBar(p: Palette): HTMLElement {
    const w = p.w;
    const active = p.store.activeBoard;
    const select = h('select', {id: 'board', class: 'board-select', 'aria-label': w('board.label'),
        onChange: (e: Event) => {
            const value = (e.target as HTMLSelectElement).value;
            if (value === NEW_BOARD) {
                p.newBoard();
            } else {
                p.store.setActiveBoard(value);
            }
        }},
    ...p.store.state.boards.map(b => h('option', {value: b.id, selected: b.id === active.id},
        (typeof b.query === 'string' ? SAVED_MARK : '') + p.boardName(b))),
    h('option', {value: NEW_BOARD}, w('board.newOption')));
    const keys = p.store.state.boards.length > 1
        ? h('kbd', {class: 'board-keys', title: w('board.keys'), 'aria-hidden': 'true'}, '← →') : null;
    if (typeof active.query === 'string')
        return h('div', {class: 'board-bar'}, select, keys, h('span', {class: 'saved-query'}, w('board.saved', {q: active.query})));
    const snippet = h('input', {id: 'snippet', class: 'mini', placeholder: w('board.snippet'), 'aria-label': w('board.snippet'),
        onKeydown: (e: KeyboardEvent) => {
            const input = e.target as HTMLInputElement;
            if (e.key === 'Enter' && input.value.trim()) {
                p.store.addSnippet(input.value);
                input.value = '';
            }
        }});
    return h('div', {class: 'board-bar'}, select, keys, snippet);
}

function list(p: Palette): HTMLElement {
    const w = p.w;
    const box = h('div', {class: 'list', onMouseleave: hidePeek, role: 'listbox', 'aria-label': w(`tab.${p.v.tab}`), 'aria-multiselectable': 'true'});
    if (!p.entries.length) {
        box.append(empty(p));
        return box;
    }
    let index = 0;
    for (const section of p.sections) {
        const title = sectionTitle(section, w);
        if (title) box.append(h('div', {class: 'section', role: 'presentation'}, title));
        for (const entry of section.entries)
            box.append(entry.type === 'group' ? groupRow(p, entry, index++) : row(p, entry.item, index++, Boolean(entry.inGroup)));
    }
    return box;
}

function empty(p: Palette): HTMLElement {
    const w = p.w;
    const saved = p.v.tab === 'boards' ? p.store.activeBoard.query : undefined;
    const [title, text] = p.v.query.trim()
        ? [w('empty.search'), w('empty.searchText', {q: p.v.query})]
        : p.v.tab === 'history' ? [w('empty.history'), w('empty.historyText')]
            : typeof saved === 'string' ? [w('empty.saved'), w('empty.savedText', {q: saved})]
                : [w('empty.board'), w('empty.boardText', {key: `${MOD}T`})];
    return h('div', {class: 'empty'}, h('strong', {}, title), h('p', {}, text));
}

function glyph(item: Item): HTMLElement {
    const seen = recognize(item);
    if (seen.swatch) return h('span', {class: 'glyph swatch', style: `background-color: ${seen.swatch}`});
    if (item.kind === 'image' && item.imagePath)
        return h('img', {class: 'glyph thumb', src: convertFileSrc(item.imagePath, 'pimg'), alt: ''});
    return h('span', {class: 'glyph'}, icon(item.kind as Kind, 14));
}

function numberKey(index: number): HTMLElement | null {
    return index < 9 ? h('kbd', {class: 'num', 'aria-hidden': 'true'}, `${MOD}${index + 1}`) : null;
}

function rowClasses(p: Palette, index: number, marked: boolean, extra = ''): string {
    return ['row', extra, index === p.v.focus ? 'focused' : '', marked ? 'marked' : ''].filter(Boolean).join(' ');
}

function onRowClick(p: Palette, index: number, open: () => void) {
    return (e: MouseEvent) => {
        if (e.shiftKey) p.mark(index, 'extend');
        else if (MOD === '⌘' ? e.metaKey : e.ctrlKey) p.mark(index, 'toggle');
        else open();
    };
}

/** An image copy shows larger while the pointer rests on it; any other row puts it away. */
function peekAt(item: Item, rowId: string): void {
    if (item.kind === 'image' && item.imagePath)
        showPeek(rowId, convertFileSrc(item.imagePath, 'pimg'));
    else
        hidePeek();
}

function row(p: Palette, item: Item, index: number, inGroup: boolean): HTMLElement {
    const marked = p.v.marks.ids.has(item.id);
    return h('div', {
        class: rowClasses(p, index, marked, inGroup ? 'nested' : ''), role: 'option', id: `row-${index}`,
        'aria-selected': String(marked), onMousemove: () => {
            p.focusAt(index);
            peekAt(item, `row-${index}`);
        },
        onClick: onRowClick(p, index, () => p.paste(item)),
    },
    index === p.v.focus ? h('span', {class: 'pastille', 'aria-hidden': 'true'}) : null,
    glyph(item),
    h('span', {class: 'texts'},
        h('span', {class: item.kind === 'code' ? 'preview mono' : 'preview'}, rowTitle(item, p.settings, p.w)),
        h('span', {class: 'detail'}, rowDetail(item, p.settings, p.w))),
    numberKey(index));
}

function groupRow(p: Palette, entry: Extract<Entry, {type: 'group'}>, index: number): HTMLElement {
    const w = p.w;
    const marked = entry.items.every(i => p.v.marks.ids.has(i.id));
    const toggleFold = () => {
        p.focusAt(index);
        p.setFold(!entry.open);
    };
    const latest = entry.items[0];
    return h('div', {
        class: rowClasses(p, index, marked, entry.open ? 'burst open' : 'burst'), role: 'option', id: `row-${index}`,
        'aria-selected': String(marked), 'aria-expanded': String(entry.open), onMousemove: () => {
            p.focusAt(index);
            hidePeek();
        },
        onClick: onRowClick(p, index, toggleFold),
    },
    index === p.v.focus ? h('span', {class: 'pastille', 'aria-hidden': 'true'}) : null,
    h('span', {class: 'glyph fold'}, icon('chevron', 14)),
    h('span', {class: 'texts'},
        h('span', {class: 'preview'}, w('burst', {n: entry.items.length})),
        h('span', {class: 'detail'}, [entry.appName && w('burst.from', {app: entry.appName}), ago(latest.createdAt, w)]
            .filter(Boolean).join(' · '))),
    numberKey(index));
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

function footer(p: Palette): HTMLElement {
    return h('footer', {class: 'footer'},
        h('span', {id: 'status', class: p.v.flash ? 'status flash' : 'status', role: 'status'}, statusText(p)),
        h('button', {class: 'hint', tabindex: '-1', onClick: () => p.open('actions')},
            h('kbd', {}, `${MOD}K`), p.w('footer.actions')));
}
