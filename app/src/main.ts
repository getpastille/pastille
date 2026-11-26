// SPDX-License-Identifier: GPL-2.0-or-later
// Point d'entrée : événements du Rust (presse-papier, ouverture, pile) et clavier.

import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';

import {Store} from './store';
import {render, type Actions, type ViewState} from './view';
import type {Clip, Item} from './types';

const FLASH_MS = 1600;
const TABS = ['history', 'boards', 'stack'] as const;

const store = new Store();
const root = document.getElementById('panel') as HTMLElement;
const v: ViewState = {
    tab: 'history', filter: 'all', query: '', selected: 0,
    confirmClear: false, flash: null, shortcuts: ['', ''],
};
let shown: Item[] = [];
let flashTimer = 0;

const flash = (text: string) => {
    v.flash = text;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => { v.flash = null; draw(); }, FLASH_MS);
    draw();
};

const act: Actions = {
    template: false,
    onQuery: e => { v.query = (e.target as HTMLInputElement).value; v.selected = 0; draw(true); },
    setTab: t => { v.tab = t; v.selected = 0; draw(); },
    setFilter: f => { v.filter = f; v.selected = 0; draw(); },
    select: i => { v.selected = i; draw(); },
    activate: item => {
        const run = v.tab === 'stack' ? store.pasteFromStack(item.id) : store.paste(item, act.template);
        run.catch(e => flash(`Échec du collage : ${e}`));
    },
    pin: item => { store.pin(item); flash(`Épinglé dans « ${store.activeBoard.name} »`); },
    pushStack: item => { store.pushStack(item); flash(`Ajouté à la pile (${store.state.stack.length})`); },
    clear: () => {
        if (v.confirmClear) { store.clearHistory(); v.confirmClear = false; flash('Historique vidé (★ gardés)'); }
        else { v.confirmClear = true; draw(); }
    },
};

/** Redessine ; garde le focus et le curseur du champ de recherche. */
function draw(keepCaret = false): void {
    const input = document.getElementById('q') as HTMLInputElement | null;
    const caret = keepCaret && input ? input.selectionStart : null;
    const hadFocus = document.activeElement === input || !document.activeElement || document.activeElement === document.body;
    ({shown} = render(root, store, v, act));
    v.selected = Math.min(v.selected, Math.max(0, shown.length - 1));
    const next = document.getElementById('q') as HTMLInputElement;
    if (hadFocus) {
        next.focus();
        if (caret !== null) next.setSelectionRange(caret, caret);
    }
}

function onKey(e: KeyboardEvent): void {
    const mod = e.metaKey || e.ctrlKey;
    const typing = (e.target as HTMLElement)?.classList?.contains('mini');
    if (e.key === 'Escape') {
        e.preventDefault();
        invoke('hide_window');
    } else if (typing) {
        return;
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        v.selected = Math.max(0, Math.min(shown.length - 1, v.selected + (e.key === 'ArrowDown' ? 1 : -1)));
        draw();
    } else if (e.key === 'Enter' && shown[v.selected]) {
        e.preventDefault();
        act.activate(shown[v.selected]);
    } else if (mod && /^[1-9]$/.test(e.key) && shown[Number(e.key) - 1]) {
        e.preventDefault();
        act.activate(shown[Number(e.key) - 1]);
    } else if (e.key === 'Delete' && shown[v.selected]) {
        e.preventDefault();
        const item = shown[v.selected];
        if (v.tab === 'history') store.removeItem(item.id);
        else if (v.tab === 'stack') store.removeFromStack(item.id);
        else store.unpin(store.activeBoard.id, item.id);
    } else if (e.key === 'Tab') {
        e.preventDefault();
        const i = TABS.indexOf(v.tab);
        act.setTab(TABS[(i + (e.shiftKey ? 2 : 1)) % TABS.length]);
    }
}

async function main(): Promise<void> {
    v.shortcuts = await invoke<[string, string]>('shortcuts');
    store.onChange(() => draw());
    await store.load();
    document.addEventListener('keydown', onKey);
    await listen<Clip>('clip', e => store.addClip(e.payload));
    await listen('opened', () => { v.selected = 0; v.confirmClear = false; draw(); });
    await listen('paste-next', async () => {
        if (!(await store.pasteFromStack()))
            console.info('clipdeck: pile vide');
    });
    draw();
}

main().catch(e => {
    root.textContent = `Clipdeck n’a pas pu démarrer : ${e}`;
});
