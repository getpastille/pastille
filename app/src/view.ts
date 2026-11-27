// SPDX-License-Identifier: GPL-2.0-or-later
// The palette: History (search, filters, days), Boards, Stack, and the shortcuts sheet.

import {convertFileSrc} from '@tauri-apps/api/core';
import {search, dayKey} from '@clipdeck/core/search';

import {h, icon} from './dom';
import {LANGS, TIPS, words, type Lang, type Words} from './i18n';
import type {Marks} from './selection';
import type {Store} from './store';
import type {Item, Kind, Tab} from './types';

const MAX_ROWS = 60;
const FILTERS = ['all', 'text', 'link', 'image', 'code'] as const;
const TABS: Tab[] = ['history', 'boards', 'stack'];
export const MAC = navigator.platform.startsWith('Mac');
export const MOD = MAC ? '⌘' : 'Ctrl+';

export interface ViewState {
    tab: Tab;
    filter: string;
    query: string;
    selected: number;
    marks: Marks;
    help: boolean;
    lang: Lang;
    tip: number;
    confirmClear: boolean;
    flash: string | null;
    shortcuts: [string, string];
}

export interface Rendered {
    shown: Item[];
}

export type Pick = 'toggle' | 'extend';

export interface Actions {
    template: boolean;
    onQuery: (e: Event) => void;
    setTab: (t: Tab) => void;
    setFilter: (f: string) => void;
    activate: (item: Item) => void;
    select: (i: number) => void;
    mark: (i: number, how: Pick) => void;
    pin: (items: Item[]) => void;
    pushStack: (items: Item[]) => void;
    remove: (items: Item[]) => void;
    clear: () => void;
    toggleHelp: () => void;
    setLang: (lang: Lang) => void;
}

type Action = [string, string, () => void, boolean?];

export const pretty = (accel: string) => accel
    .replace('CommandOrControl', MAC ? '⌘' : 'Ctrl')
    .replace('Cmd+', '⌘').replace('Shift+', '⇧').replace('Cmd', '⌘').replace('Shift', '⇧');

function preview(item: Item, w: Words): string {
    if (item.kind === 'image')
        return item.ocrText ? `🖼 ${item.ocrText}` : w('kind.image');
    return item.text.replace(/\s+/g, ' ').trim();
}

function ago(ts: number, w: Words): string {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return w('ago.now');
    if (s < 3600) return w('ago.min', {n: Math.floor(s / 60)});
    if (s < 86400) return w('ago.hour', {n: Math.floor(s / 3600)});
    return w('ago.day', {n: Math.floor(s / 86400)});
}

export function render(root: HTMLElement, store: Store, v: ViewState, act: Actions): Rendered {
    const w = words(v.lang);
    const list = h('div', {class: 'list', role: 'listbox', 'aria-multiselectable': 'true'});
    const toolbar = h('div', {class: 'toolbar'});
    let shown: Item[] = [];
    if (v.help) list.append(...helpSheet(v, w));
    else if (v.tab === 'history') shown = history(list, toolbar, store, v, act, w);
    else if (v.tab === 'boards') shown = boards(list, store, v, act, w);
    else shown = stack(list, toolbar, store, v, act, w);

    root.replaceChildren(header(store, v, w), searchBox(v, act, w), tabs(store, v, act, w),
        toolbar, list, keysLine(shown, v, w), footer(store, v, act, w));
    act.template = !v.help && v.tab === 'boards';
    list.querySelector('.row.selected')?.scrollIntoView({block: 'nearest'});
    return {shown};
}

function header(store: Store, v: ViewState, w: Words): HTMLElement {
    const {state} = store;
    const ocr = state.items.filter(i => i.ocrText).length;
    const parts = [w('subtitle.count', {n: state.items.length}), ocr ? w('subtitle.ocr', {n: ocr}) : '', w('subtitle.local')];
    const subtitle = v.flash
        ? h('span', {class: 'subtitle flash'}, `✓ ${v.flash}`)
        : h('span', {class: 'subtitle'}, store.paused ? w('subtitle.paused') : parts.filter(Boolean).join(' · '));
    return h('header', {class: 'header'},
        h('div', {class: 'logo'}, icon('stack', 16)),
        h('div', {class: 'titles'}, h('strong', {}, 'Clipdeck'), subtitle),
        h('kbd', {}, pretty(v.shortcuts[0])));
}

function searchBox(v: ViewState, act: Actions, w: Words): HTMLElement {
    return h('label', {class: 'search'}, icon('search', 15),
        h('input', {id: 'q', type: 'search', placeholder: w('search.placeholder'),
            value: v.query, autocomplete: 'off', spellcheck: 'false', onInput: act.onQuery}));
}

function tabs(store: Store, v: ViewState, act: Actions, w: Words): HTMLElement {
    const label = (t: Tab) => t === 'stack' ? w('tab.stack', {n: store.state.stack.length}) : w(`tab.${t}`);
    return h('nav', {class: 'tabs'}, ...TABS.map(t =>
        h('button', {class: v.tab === t && !v.help ? 'tab active' : 'tab', onClick: () => act.setTab(t)}, label(t))));
}

function history(list: HTMLElement, toolbar: HTMLElement, store: Store, v: ViewState, act: Actions, w: Words): Item[] {
    FILTERS.forEach(key => toolbar.append(
        h('button', {class: v.filter === key ? 'chip active' : 'chip', onClick: () => act.setFilter(key)}, w(`filter.${key}`))));
    const found: Item[] = search(store.state.items, v.query, v.filter);
    const shown = found.slice(0, MAX_ROWS);
    if (!found.length)
        list.append(v.query
            ? empty(w('empty.noResult'), w('empty.noResultText', {q: v.query}))
            : empty(w('empty.history'), w('empty.historyText')));
    else if (v.query)
        list.append(section(found.length > 1 ? w('results.other', {n: found.length}) : w('results.one')));
    let bucket = '';
    shown.forEach((item, i) => {
        const b = dayKey(item.createdAt);
        if (!v.query && b !== bucket) {
            bucket = b;
            list.append(section(w(`day.${b}`)));
        }
        list.append(row(item, i, v, act, w, [
            ['star', item.starred ? w('action.unkeep') : w('action.keep'), () => store.toggleStar(item.id), item.starred],
            ['pin', w('action.pin', {board: store.activeBoard.name}), () => act.pin([item])],
            ['plus', w('action.stack'), () => act.pushStack([item])],
            ['trash', w('action.delete'), () => act.remove([item])],
        ]));
    });
    return shown;
}

function boards(list: HTMLElement, store: Store, v: ViewState, act: Actions, w: Words): Item[] {
    const active = store.activeBoard;
    const onEnter = (run: (value: string) => void) => (e: KeyboardEvent) => {
        const input = e.target as HTMLInputElement;
        if (e.key === 'Enter' && input.value.trim()) run(input.value);
    };
    list.append(
        h('div', {class: 'boards'}, section(w('boards.title')),
            ...store.state.boards.map(b => h('button', {class: b.id === active.id ? 'board active' : 'board',
                onClick: () => store.setActiveBoard(b.id)}, icon('pin', 14), h('span', {}, b.name), h('em', {}, String(b.items.length)))),
            h('input', {class: 'mini', placeholder: w('boards.new'), onKeydown: onEnter(value => store.addBoard(value.trim()))})),
        section(active.name),
        h('div', {class: 'snippet'},
            h('input', {class: 'mini', placeholder: w('boards.snippet'), onKeydown: onEnter(value => store.addSnippet(value))}),
            h('button', {class: 'icon-btn', title: w('boards.remove'), onClick: () => store.removeBoard(active.id)}, icon('trash', 14))));
    const shown = search(active.items, v.query);
    if (!shown.length)
        list.append(empty(w('empty.board'), w('empty.boardText')));
    shown.forEach((item, i) => list.append(row(item, i, v, act, w, [
        ['plus', w('action.stack'), () => act.pushStack([item])],
        ['trash', w('action.unpin'), () => act.remove([item])],
    ])));
    return shown;
}

function stack(list: HTMLElement, toolbar: HTMLElement, store: Store, v: ViewState, act: Actions, w: Words): Item[] {
    const next = pretty(v.shortcuts[1]);
    toolbar.append(h('span', {class: 'hint'}, w('stack.next', {key: next})),
        h('button', {class: 'chip', onClick: () => store.clearStack()}, w('stack.clear')));
    const shown = store.state.stack;
    if (!shown.length)
        list.append(empty(w('empty.stack'), w('empty.stackText', {key: next})));
    shown.forEach((item, i) => list.append(row(item, i, v, act, w, [
        ['trash', w('action.unstack'), () => act.remove([item])],
    ])));
    return shown;
}

function helpSheet(v: ViewState, w: Words): HTMLElement[] {
    const lines: Array<[string, string]> = [
        ['↵', w('help.paste')], [`${MOD}1…9`, w('help.pasteN')], ['↑ ↓', w('help.move')],
        ['⇧↑ ⇧↓ · ⇧-click', w('help.extend')], [`${MOD}-click`, w('help.pick')], [`${MOD}A`, w('help.all')],
        ['⌫ · Del', w('help.delete')], [`${MOD}Z`, w('help.undo')], [`${MOD}S`, w('help.keep')],
        [`${MOD}E`, w('help.stack')], [`${MOD}T`, w('help.pin')], [`${MOD}C`, w('help.copy')],
        ['Tab · ⇧Tab', w('help.tabs')], [`${MOD}F`, w('help.search')], ['Esc', w('help.escape')],
        [pretty(v.shortcuts[0]), w('help.open')], [pretty(v.shortcuts[1]), w('help.next')],
    ];
    return [section(w('help.title')), h('div', {class: 'help'}, ...lines.map(([keys, what]) =>
        h('div', {class: 'help-row'}, h('span', {}, what), h('kbd', {}, keys))))];
}

function keysLine(shown: Item[], v: ViewState, w: Words): HTMLElement {
    let text = '';
    if (v.help) text = w('help.close', {mod: MOD});
    else if (v.marks.ids.size) text = `${w('marks.count', {n: v.marks.ids.size})} · ${w('marks.hint', {mod: MOD})}`;
    else if (shown.length) text = w('tip.prefix') + w(TIPS[v.tip % TIPS.length], {mod: MOD, next: pretty(v.shortcuts[1])});
    return h('div', {class: v.marks.ids.size && !v.help ? 'keys marked' : 'keys'}, text);
}

function footer(store: Store, v: ViewState, act: Actions, w: Words): HTMLElement {
    const clear = v.tab === 'history' && store.state.items.length && !v.help
        ? h('button', {class: v.confirmClear ? 'chip danger' : 'chip', onClick: act.clear},
            v.confirmClear ? w('footer.confirm') : w('footer.clear'))
        : null;
    const langs = h('span', {class: 'langs', role: 'group', 'aria-label': w('help.language')}, ...LANGS.map(lang =>
        h('button', {class: lang === v.lang ? 'chip active' : 'chip', title: words(lang)('lang.name'),
            onClick: () => act.setLang(lang)}, lang.toUpperCase())));
    return h('footer', {class: 'footer'},
        h('button', {class: 'chip', onClick: () => store.togglePause()}, store.paused ? w('footer.resume') : w('footer.pause')),
        clear,
        h('span', {class: 'spacer'}),
        h('button', {class: v.help ? 'chip active' : 'chip', title: `${w('footer.help')} (${MOD}/)`, onClick: act.toggleHelp}, '?'),
        langs);
}

function row(item: Item, index: number, v: ViewState, act: Actions, w: Words, actions: Action[]): HTMLElement {
    const badge = item.kind === 'image' && item.imagePath
        ? h('img', {class: 'thumb', src: convertFileSrc(item.imagePath), alt: ''})
        : h('span', {class: `badge kind-${item.kind}`}, icon(item.kind, 13));
    const meta = [w(`kind.${item.kind as Kind}`), ago(item.createdAt, w)];
    if (item.ocrText) meta.push(w('meta.ocr'));
    if (item.starred) meta.push(w('meta.starred'));
    const marked = v.marks.ids.has(item.id);
    const classes = ['row', index === v.selected ? 'selected' : '', marked ? 'marked' : ''].filter(Boolean).join(' ');
    const onClick = (e: MouseEvent) => {
        if (e.shiftKey) act.mark(index, 'extend');
        else if (MAC ? e.metaKey : e.ctrlKey) act.mark(index, 'toggle');
        else act.activate(item);
    };
    return h('div', {class: classes, role: 'option', 'aria-selected': String(marked),
        onMousemove: () => index !== v.selected && act.select(index)},
    h('button', {class: 'row-main', onClick},
        badge,
        h('span', {class: 'texts'},
            h('span', {class: item.kind === 'code' ? 'preview mono' : 'preview'}, preview(item, w).slice(0, 300)),
            h('span', {class: 'meta'}, meta.join('  ·  '))),
        index < 9 ? h('span', {class: 'num'}, String(index + 1)) : null),
    h('span', {class: 'actions'}, ...actions.map(([name, title, fn, on]) =>
        h('button', {class: on ? 'icon-btn on' : 'icon-btn', title, 'aria-label': title,
            onClick: (e: Event) => { e.stopPropagation(); fn(); }}, icon(name, 14)))));
}

function section(text: string): HTMLElement {
    return h('div', {class: 'section'}, text);
}

function empty(title: string, text: string): HTMLElement {
    return h('div', {class: 'empty'}, h('strong', {}, title), h('p', {}, text));
}
