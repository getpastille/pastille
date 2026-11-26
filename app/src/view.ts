// SPDX-License-Identifier: GPL-2.0-or-later
// Rendu de la palette : Historique (recherche, filtres, jours), Tableaux, Pile.

import {convertFileSrc} from '@tauri-apps/api/core';
import {search, dayBucket} from '@clipdeck/core/search';

import {h, icon} from './dom';
import type {Store} from './store';
import type {Item, Kind, Tab} from './types';

const MAX_ROWS = 60;
const KIND_LABELS: Record<Kind, string> = {text: 'Texte', link: 'Lien', code: 'Code', image: 'Image', file: 'Fichiers'};
const FILTERS: Array<[string, string]> = [
    ['all', 'Tout'], ['text', 'Texte'], ['link', 'Liens'], ['image', 'Images'], ['code', 'Code'],
];

export interface ViewState {
    tab: Tab;
    filter: string;
    query: string;
    selected: number;
    confirmClear: boolean;
    flash: string | null;
    shortcuts: [string, string];
}

export interface Rendered {
    shown: Item[];
}

function preview(item: Item): string {
    if (item.kind === 'image')
        return item.ocrText ? `🖼 ${item.ocrText}` : 'Image';
    return item.text.replace(/\s+/g, ' ').trim();
}

function ago(ts: number): string {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return 'à l’instant';
    if (s < 3600) return `${Math.floor(s / 60)} min`;
    if (s < 86400) return `${Math.floor(s / 3600)} h`;
    return `${Math.floor(s / 86400)} j`;
}

const pretty = (accel: string) => accel
    .replace('CommandOrControl', navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl')
    .replace('Cmd', '⌘').replace('Shift', '⇧');

export function render(root: HTMLElement, store: Store, v: ViewState, act: Actions): Rendered {
    const {state} = store;
    const ocr = state.items.filter(i => i.ocrText).length;
    const subtitle = v.flash
        ? h('span', {class: 'subtitle flash'}, `✓ ${v.flash}`)
        : h('span', {class: 'subtitle'}, store.paused
            ? 'En pause : rien n’est enregistré'
            : `${state.items.length} éléments${ocr ? ` · ${ocr} images lues` : ''} · 100 % local`);

    const header = h('header', {class: 'header'},
        h('div', {class: 'logo'}, icon('stack', 18)),
        h('div', {class: 'titles'}, h('strong', {}, 'Clipdeck'), subtitle),
        h('kbd', {}, pretty(v.shortcuts[0])));

    const searchBox = h('label', {class: 'search'}, icon('search', 15),
        h('input', {id: 'q', type: 'search', placeholder: 'Rechercher… (texte, images, liens)',
            value: v.query, autocomplete: 'off', spellcheck: 'false', onInput: act.onQuery}));

    const tabs = h('nav', {class: 'tabs'}, ...(['history', 'boards', 'stack'] as Tab[]).map(t =>
        h('button', {class: v.tab === t ? 'tab active' : 'tab', onClick: () => act.setTab(t)},
            t === 'history' ? 'Historique' : t === 'boards' ? 'Tableaux' : `Pile · ${state.stack.length}`)));

    const list = h('div', {class: 'list', role: 'listbox'});
    const toolbar = h('div', {class: 'toolbar'});
    let shown: Item[] = [];
    let template = false;

    if (v.tab === 'history') {
        FILTERS.forEach(([key, label]) => toolbar.append(
            h('button', {class: v.filter === key ? 'chip active' : 'chip', onClick: () => act.setFilter(key)}, label)));
        const found: Item[] = search(state.items, v.query, v.filter);
        shown = found.slice(0, MAX_ROWS);
        if (!found.length)
            list.append(empty(v.query ? 'Aucun résultat' : 'Rien pour l’instant',
                v.query ? `Rien ne contient « ${v.query} ».` : 'Copiez du texte, un lien ou une image : il apparaîtra ici.'));
        else if (v.query)
            list.append(h('div', {class: 'section'}, `${found.length} résultat${found.length > 1 ? 's' : ''}`));
        let bucket = '';
        shown.forEach((item, i) => {
            const b = dayBucket(item.createdAt);
            if (!v.query && b !== bucket) {
                bucket = b;
                list.append(h('div', {class: 'section'}, b));
            }
            list.append(row(item, i, v, act, [
                ['star', item.starred ? 'Ne plus garder' : 'Garder (jamais effacé)', () => store.toggleStar(item.id), item.starred],
                ['pin', `Épingler dans « ${store.activeBoard.name} »`, () => act.pin(item)],
                ['plus', 'Ajouter à la pile', () => act.pushStack(item)],
                ['trash', 'Supprimer', () => store.removeItem(item.id)],
            ]));
        });
    } else if (v.tab === 'boards') {
        template = true;
        const active = store.activeBoard;
        const boards = h('div', {class: 'boards'}, h('div', {class: 'section'}, 'Tableaux'),
            ...state.boards.map(b => h('button', {class: b.id === active.id ? 'board active' : 'board',
                onClick: () => store.setActiveBoard(b.id)}, icon('pin', 14), h('span', {}, b.name), h('em', {}, String(b.items.length)))),
            h('input', {class: 'mini', placeholder: '+ Nouveau tableau…', onKeydown: (e: KeyboardEvent) => {
                const input = e.target as HTMLInputElement;
                if (e.key === 'Enter' && input.value.trim()) store.addBoard(input.value.trim());
            }}));
        list.append(boards, h('div', {class: 'section'}, active.name),
            h('div', {class: 'snippet'},
                h('input', {class: 'mini', placeholder: 'Snippet… {{date}} {{time}} {{clipboard}}', onKeydown: (e: KeyboardEvent) => {
                    const input = e.target as HTMLInputElement;
                    if (e.key === 'Enter' && input.value.trim()) store.addSnippet(input.value);
                }}),
                h('button', {class: 'icon-btn', title: 'Supprimer ce tableau', onClick: () => store.removeBoard(active.id)}, icon('trash', 14))));
        shown = search(active.items, v.query);
        if (!shown.length)
            list.append(empty('Tableau vide', 'Épinglez depuis l’historique, ou écrivez un snippet ci-dessus.'));
        shown.forEach((item, i) => list.append(row(item, i, v, act, [
            ['plus', 'Ajouter à la pile', () => act.pushStack(item)],
            ['trash', 'Retirer du tableau', () => store.unpin(active.id, item.id)],
        ])));
    } else {
        toolbar.append(h('span', {class: 'hint'}, `Coller le suivant : ${pretty(v.shortcuts[1])}`),
            h('button', {class: 'chip', onClick: () => store.clearStack()}, 'Vider'));
        shown = state.stack;
        if (!shown.length)
            list.append(empty('Pile vide', `Ajoutez des éléments avec « + », puis ${pretty(v.shortcuts[1])} les colle un par un.`));
        shown.forEach((item, i) => list.append(row(item, i, v, act, [
            ['trash', 'Retirer de la pile', () => store.removeFromStack(item.id)],
        ])));
    }

    const mod = navigator.platform.startsWith('Mac') ? '⌘' : 'Ctrl+';
    const keys = h('div', {class: 'keys'}, shown.length ? `↵ coller · ${mod}1…9 · ↑↓ · Suppr · Échap` : '');
    const footer = h('footer', {class: 'footer'},
        h('button', {class: 'chip', onClick: () => store.togglePause()}, store.paused ? '▶ Reprendre' : '⏸ Pause'),
        v.tab === 'history' && state.items.length
            ? h('button', {class: v.confirmClear ? 'chip danger' : 'chip', onClick: act.clear},
                v.confirmClear ? 'Confirmer : tout effacer ?' : 'Vider l’historique')
            : null);

    root.replaceChildren(header, searchBox, tabs, toolbar, list, keys, footer);
    act.template = template;
    list.querySelector('.row.selected')?.scrollIntoView({block: 'nearest'});
    return {shown};
}

export interface Actions {
    template: boolean;
    onQuery: (e: Event) => void;
    setTab: (t: Tab) => void;
    setFilter: (f: string) => void;
    activate: (item: Item) => void;
    select: (i: number) => void;
    pin: (item: Item) => void;
    pushStack: (item: Item) => void;
    clear: () => void;
}

type Action = [string, string, () => void, boolean?];

function row(item: Item, index: number, v: ViewState, act: Actions, actions: Action[]): HTMLElement {
    const badge = item.kind === 'image' && item.imagePath
        ? h('img', {class: 'thumb', src: convertFileSrc(item.imagePath), alt: ''})
        : h('span', {class: `badge kind-${item.kind}`}, icon(item.kind, 14));
    const meta = [KIND_LABELS[item.kind], ago(item.createdAt)];
    if (item.ocrText) meta.push('texte lu');
    if (item.starred) meta.push('★ gardé');
    return h('div', {class: index === v.selected ? 'row selected' : 'row', role: 'option',
        onMousemove: () => index !== v.selected && act.select(index)},
    h('button', {class: 'row-main', onClick: () => act.activate(item)},
        badge,
        h('span', {class: 'texts'},
            h('span', {class: item.kind === 'code' ? 'preview mono' : 'preview'}, preview(item).slice(0, 300)),
            h('span', {class: 'meta'}, meta.join('  ·  '))),
        index < 9 ? h('span', {class: 'num'}, String(index + 1)) : null),
    h('span', {class: 'actions'}, ...actions.map(([name, title, fn, on]) =>
        h('button', {class: on ? 'icon-btn on' : 'icon-btn', title, 'aria-label': title,
            onClick: (e: Event) => { e.stopPropagation(); fn(); }}, icon(name, 14)))));
}

function empty(title: string, text: string): HTMLElement {
    return h('div', {class: 'empty'}, h('strong', {}, title), h('p', {}, text));
}
