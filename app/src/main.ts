// SPDX-License-Identifier: GPL-2.0-or-later
// Entry point: events from the Rust side (clipboard, opening, stack) and the keyboard.

import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';

import {readLang, words, writeLang, TIPS, type Lang} from './i18n';
import {command, type Command} from './keys';
import {NO_MARKS, extend, keepShown, selectAll, targets, toggle} from './selection';
import {Store} from './store';
import {render, pretty, MAC, MOD, type Actions, type ViewState} from './view';
import type {Clip, Item, Tab} from './types';

const FLASH_MS = 1600;
const TABS: Tab[] = ['history', 'boards', 'stack'];

const store = new Store();
const root = document.getElementById('panel') as HTMLElement;
const v: ViewState = {
    tab: 'history', filter: 'all', query: '', selected: 0, marks: NO_MARKS, help: false,
    lang: readLang(), tip: Date.now() % TIPS.length, confirmClear: false, flash: null, shortcuts: ['', ''],
};
let shown: Item[] = [];
let flashTimer = 0;

const w = () => words(v.lang);

const flash = (text: string) => {
    v.flash = text;
    clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => { v.flash = null; draw(); }, FLASH_MS);
    draw();
};

const reset = () => { v.selected = 0; v.marks = NO_MARKS; v.confirmClear = false; };

function removeAll(items: Item[]): void {
    if (!items.length) return;
    const ids = items.map(i => i.id);
    if (v.tab === 'history') store.removeItems(ids);
    else if (v.tab === 'stack') store.removeFromStack(ids);
    else store.unpin(store.activeBoard.id, ids);
    v.marks = NO_MARKS;
    flash(w()('flash.deleted', {n: ids.length, mod: MOD}));
}

const act: Actions = {
    template: false,
    onQuery: e => { v.query = (e.target as HTMLInputElement).value; v.selected = 0; draw(true); },
    setTab: t => { v.tab = t; v.help = false; reset(); draw(); },
    setFilter: f => { v.filter = f; v.selected = 0; draw(); },
    select: i => { v.selected = i; draw(); },
    mark: (i, how) => {
        const ids = shown.map(item => item.id);
        v.marks = how === 'extend' ? extend(v.marks, ids, v.selected, i) : toggle(v.marks, ids[i], i);
        v.selected = i;
        draw();
    },
    activate: item => {
        const run = v.tab === 'stack' ? store.pasteFromStack(item.id) : store.paste(item, act.template);
        run.catch(e => flash(w()('flash.pasteFailed', {error: String(e)})));
    },
    pin: items => {
        store.pin(items);
        const board = store.activeBoard.name;
        flash(items.length > 1 ? w()('flash.pinnedMany', {n: items.length, board}) : w()('flash.pinned', {board}));
    },
    pushStack: items => { store.pushStack(items); flash(w()('flash.stacked', {n: store.state.stack.length})); },
    remove: removeAll,
    clear: () => {
        if (v.confirmClear) { store.clearHistory(); v.confirmClear = false; flash(w()('flash.cleared')); }
        else { v.confirmClear = true; draw(); }
    },
    toggleHelp: () => { v.help = !v.help; draw(); },
    setLang: lang => { v.lang = lang; writeLang(lang); syncTray(lang); draw(); },
};

function syncTray(lang: Lang): void {
    const t = words(lang);
    invoke('set_tray_labels', {open: t('tray.open', {key: pretty(v.shortcuts[0])}), quit: t('tray.quit')})
        .catch(e => console.error('clipdeck: tray labels', e));
}

/** Redraws; keeps the focus and the caret of the search field. */
function draw(keepCaret = false): void {
    const input = document.getElementById('q') as HTMLInputElement | null;
    const caret = keepCaret && input ? input.selectionStart : null;
    const hadFocus = document.activeElement === input || !document.activeElement || document.activeElement === document.body;
    ({shown} = render(root, store, v, act));
    const marks = keepShown(v.marks, shown.map(i => i.id));
    v.selected = Math.min(v.selected, Math.max(0, shown.length - 1));
    if (marks !== v.marks) {
        v.marks = marks;
        ({shown} = render(root, store, v, act));
    }
    const next = document.getElementById('q') as HTMLInputElement;
    if (hadFocus) {
        next.focus();
        if (caret !== null) next.setSelectionRange(caret, caret);
    }
}

function keep(items: Item[]): void {
    if (v.tab !== 'history' || !items.length) return;
    const starred = !items.every(i => i.starred);
    store.setStarred(items.map(i => i.id), starred);
    flash(w()(starred ? 'flash.kept' : 'flash.unkept', {n: items.length}));
}

function run(c: Command): void {
    const focused = shown[v.selected];
    const chosen = () => targets(v.marks, shown, v.selected);
    switch (c.kind) {
    case 'close': invoke('hide_window'); break;
    case 'unmark': v.marks = NO_MARKS; draw(); break;
    case 'closeHelp': case 'help': act.toggleHelp(); break;
    case 'move':
        v.selected = Math.max(0, Math.min(shown.length - 1, v.selected + c.step));
        draw(); break;
    case 'extend': {
        const to = Math.max(0, Math.min(shown.length - 1, v.selected + c.step));
        v.marks = extend(v.marks, shown.map(i => i.id), v.selected, to);
        v.selected = to;
        draw(); break;
    }
    case 'paste': if (focused) act.activate(focused); break;
    case 'pasteNth': if (shown[c.index]) act.activate(shown[c.index]); break;
    case 'selectAll': v.marks = selectAll(v.marks, shown.map(i => i.id)); draw(); break;
    case 'delete': removeAll(chosen()); break;
    case 'undo': if (store.undo()) flash(w()('flash.restored')); break;
    case 'keep': keep(chosen()); break;
    case 'stack': if (chosen().length && v.tab !== 'stack') act.pushStack(chosen()); break;
    case 'pin': if (chosen().length && v.tab === 'history') act.pin(chosen()); break;
    case 'copy':
        if (focused) store.copy(focused).then(() => flash(w()('flash.copied')))
            .catch(e => flash(w()('flash.pasteFailed', {error: String(e)})));
        break;
    case 'tab': act.setTab(TABS[(TABS.indexOf(v.tab) + c.step + TABS.length) % TABS.length]); break;
    case 'focusSearch': {
        const input = document.getElementById('q') as HTMLInputElement;
        input.focus();
        input.select();
        break;
    }
    }
}

function onKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const input = document.getElementById('q') as HTMLInputElement | null;
    const c = command(
        {key: e.key, meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey},
        {
            mac: MAC,
            typingElsewhere: Boolean(target?.classList?.contains('mini')),
            queryEmpty: !v.query,
            queryTextSelected: Boolean(input && target === input && input.selectionStart !== input.selectionEnd),
            hasMarks: v.marks.ids.size > 0,
            helpOpen: v.help,
            canUndo: store.canUndo,
        });
    if (!c) return;
    e.preventDefault();
    run(c);
}

async function main(): Promise<void> {
    v.shortcuts = await invoke<[string, string]>('shortcuts');
    syncTray(v.lang);
    store.onChange(() => draw());
    await store.load();
    document.addEventListener('keydown', onKey);
    await listen<Clip>('clip', e => store.addClip(e.payload));
    await listen('opened', () => { reset(); v.help = false; v.tip += 1; draw(); });
    await listen('paste-next', async () => {
        if (!(await store.pasteFromStack()))
            console.info('clipdeck: the stack is empty');
    });
    draw();
}

main().catch(e => {
    root.textContent = words(readLang())('error.start', {error: String(e)});
});
