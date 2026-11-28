// SPDX-License-Identifier: MIT
// The palette's state and every operation on it; the keyboard, ⌘K and the mouse all come here.

import {invoke} from '@tauri-apps/api/core';

import {flatten, historySections, itemsOf, plainSection, type Entry, type Section} from './entries';
import {TIPS, words, type Words} from './i18n';
import type {Command, Overlay} from './keys';
import {NO_MARKS, extend, keepShown, selectAll, toggle, type Marks} from './selection';
import {allowApp, excludeApp, isPaused, normalizeSettings, pauseEnd, type Pause} from './settings';
import {Store} from './store';
import type {Item, Settings, SourceApp, Tab} from './types';

export const MAC = typeof navigator !== 'undefined' && navigator.platform.startsWith('Mac');
export const MOD = MAC ? '⌘' : 'Ctrl+';
const TABS: Tab[] = ['history', 'boards'];
const FLASH_MS = 1800;
const OPEN_SAMPLES = 20;
const SLOW_OPEN_MS = 400;
const ACCESS_POLL_MS = 1000;

export interface ViewState {
    tab: Tab;
    query: string;
    focus: number;
    marks: Marks;
    unfolded: ReadonlySet<string>;
    overlay: Overlay | null;
    /** The filter typed in an overlay list (actions, boards). */
    overlayQuery: string;
    overlayIndex: number;
    /** What the edit overlay and the permission card work on. */
    subject: Item | null;
    pendingOriginal: boolean;
    /** The board picker only creates a board, it pins nothing. */
    boardOnly: boolean;
    /** The board picker opens the chosen board instead of pinning to it. */
    boardGoto: boolean;
    flash: string | null;
    tip: number;
    ignored: {day: string, secret: number, excluded: number};
    openTimes: number[];
    /** The shortcut that opens the palette. */
    shortcut: string;
    /** What reads the text of images, as the Rust side reports it. */
    ocrEngine: OcrEngine;
}

export type OcrEngine = 'vision' | 'tesseract' | 'none';

const today = () => new Date().toDateString();

export class Palette {
    readonly store = new Store();
    settings: Settings = normalizeSettings({});
    v: ViewState = {
        tab: 'history', query: '', focus: 0, marks: NO_MARKS, unfolded: new Set(),
        overlay: null, overlayQuery: '', overlayIndex: 0, subject: null, pendingOriginal: false, boardOnly: false, boardGoto: false,
        flash: null, tip: Date.now() % TIPS.length, ignored: {day: today(), secret: 0, excluded: 0},
        openTimes: [], shortcut: '', ocrEngine: 'none',
    };
    sections: Section[] = [];
    entries: Entry[] = [];
    private flashTimer = 0;
    private accessTimer = 0;
    private pauseTimer = 0;

    constructor(readonly redraw: () => void) {}

    get w(): Words {
        return words(this.settings.lang);
    }

    /** Recomputes what the list shows; called before each drawing. */
    refresh(): void {
        const {store, v} = this;
        this.sections = v.tab === 'history'
            ? historySections(store.state.items, {text: v.query, unfolded: v.unfolded})
            : plainSection(store.activeItems, v.query);
        this.entries = flatten(this.sections);
        v.focus = Math.min(v.focus, Math.max(0, this.entries.length - 1));
        v.marks = keepShown(v.marks, this.entries.flatMap(itemsOf).map(i => i.id));
    }

    get focused(): Entry | undefined {
        return this.entries[this.v.focus];
    }

    /** What an action applies to: the marked copies, or the focused entry's. */
    targets(): Item[] {
        const {marks} = this.v;
        if (marks.ids.size)
            return this.entries.flatMap(itemsOf).filter((item, i, all) =>
                marks.ids.has(item.id) && all.findIndex(o => o.id === item.id) === i);
        return itemsOf(this.focused);
    }

    flash(text: string): void {
        this.v.flash = text;
        clearTimeout(this.flashTimer);
        this.flashTimer = window.setTimeout(() => { this.v.flash = null; this.redraw(); }, FLASH_MS);
        this.redraw();
    }

    reset(): void {
        Object.assign(this.v, {focus: 0, marks: NO_MARKS, overlay: null, overlayQuery: '', subject: null});
    }

    // ── Settings ────────────────────────────────────────────────────────────

    async loadSettings(): Promise<void> {
        this.settings = normalizeSettings(await invoke('load_settings'));
    }

    async saveSettings(next: Settings): Promise<void> {
        this.settings = next;
        this.redraw();
        try {
            this.settings = normalizeSettings(await invoke('save_settings', {settings: next}));
            this.v.shortcut = await invoke<string>('open_shortcut');
        } catch (e) {
            console.error('pastille: settings not saved', e);
        }
        this.applyRetention();
        this.syncTray();
        this.redraw();
    }

    applyRetention(): void {
        this.store.applyRetention({keepDays: this.settings.keepDays, hideSecrets: this.settings.hideSecrets});
    }

    syncTray(): void {
        const w = this.w;
        const labels = {
            open: w('tray.open'), pause: this.paused ? w('tray.resume') : w('tray.pause'),
            settings: w('tray.settings'), quit: w('tray.quit'),
        };
        invoke('tray_labels', {labels}).catch(e => console.error('pastille: tray labels', e));
    }

    /** Shows a check in the menu bar for a moment after a paste. */
    pastedTick(): void {
        invoke('tray_state', {pasted: true}).catch(e => console.error('pastille: tray state', e));
    }

    get paused(): boolean {
        return isPaused(this.settings, Date.now());
    }

    /** The time a pause ends, as the interface shows it. */
    pausedUntilText(): string {
        const until = new Date(this.settings.pausedUntil);
        const sameDay = until.toDateString() === new Date().toDateString();
        return until.toLocaleString(this.settings.lang, sameDay ? {hour: '2-digit', minute: '2-digit'} : {weekday: 'long', hour: '2-digit', minute: '2-digit'});
    }

    // ── Events from the Rust side ───────────────────────────────────────────

    countIgnored(reason: 'secret' | 'excluded'): void {
        const {ignored} = this.v;
        const base = ignored.day === today() ? ignored : {day: today(), secret: 0, excluded: 0};
        this.v.ignored = {...base, [reason]: base[reason] + 1};
        this.redraw();
    }

    /** Each opening starts from the same place: History, an empty search, the latest copy. */
    opened(at: number): void {
        this.reset();
        Object.assign(this.v, {tab: 'history', query: '', unfolded: new Set()});
        this.v.tip += 1;
        this.redraw();
        requestAnimationFrame(() => {
            const ms = Math.max(0, Date.now() - at);
            this.v.openTimes = [...this.v.openTimes, ms].slice(-OPEN_SAMPLES);
            if (ms > SLOW_OPEN_MS)
                invoke('report_open', {ms}).catch(e => console.error('pastille: report', e));
        });
    }

    showSearch(q: string): void {
        this.reset();
        Object.assign(this.v, {tab: 'history', query: q});
        this.redraw();
    }

    // ── Navigation ──────────────────────────────────────────────────────────

    setTab(tab: Tab): void {
        this.v.tab = tab;
        this.reset();
        this.redraw();
    }

    setQuery(query: string): void {
        Object.assign(this.v, {query, focus: 0});
        this.redraw();
    }

    focusAt(index: number): void {
        if (index !== this.v.focus) {
            this.v.focus = index;
            this.redraw();
        }
    }

    mark(index: number, how: 'toggle' | 'extend'): void {
        const ids = this.entries.map(e => e.type === 'item' ? e.item.id : e.id);
        const entry = this.entries[index];
        if (!entry) return;
        if (how === 'extend') {
            this.v.marks = this.markRange(this.v.focus, index);
        } else {
            const items = itemsOf(entry);
            this.v.marks = items.length === 1 ? toggle(this.v.marks, ids[index], index)
                : {ids: new Set([...this.v.marks.ids, ...items.map(i => i.id)]), anchor: index};
        }
        this.v.focus = index;
        this.redraw();
    }

    private markRange(from: number, to: number): Marks {
        const ids = this.entries.map(e => e.type === 'item' ? e.item.id : e.id);
        const range = extend(this.v.marks, ids, from, to);
        const expanded = this.entries.filter(e => range.ids.has(e.type === 'item' ? e.item.id : e.id)).flatMap(itemsOf);
        return {ids: new Set(expanded.map(i => i.id)), anchor: range.anchor};
    }

    setFold(open: boolean): void {
        const entry = this.focused;
        const groupId = entry?.type === 'group' ? entry.id : entry?.inGroup;
        if (!groupId) return;
        const unfolded = new Set(this.v.unfolded);
        if (open) unfolded.add(groupId);
        else unfolded.delete(groupId);
        this.v.unfolded = unfolded;
        this.refresh();
        this.v.focus = Math.max(0, this.entries.findIndex(e => e.type === 'group' && e.id === groupId));
        this.redraw();
    }

    // ── Overlays ────────────────────────────────────────────────────────────

    open(overlay: Overlay): void {
        if ((overlay === 'preview' || overlay === 'edit') && !this.focused) return;
        if (overlay === 'edit' && this.focused?.type !== 'item') return;
        const subject = overlay === 'edit' || overlay === 'preview' ? itemsOf(this.focused)[0] ?? null : this.v.subject;
        Object.assign(this.v, {overlay, overlayIndex: 0, subject, overlayQuery: overlay === 'edit' ? subject?.text ?? '' : ''});
        this.redraw();
    }

    newBoard(): void {
        this.v.boardOnly = true;
        this.open('boards');
    }

    /** ⌘K « Go to a board… »: the picker of ⌘T, which opens the board chosen. */
    pickBoard(): void {
        this.v.boardGoto = true;
        this.open('boards');
    }

    goToBoard(id: string): void {
        this.store.goToBoard(id);
        this.closeOverlay();
        this.setTab('boards');
    }

    stepBoard(step: 1 | -1): void {
        if (this.v.tab !== 'boards' || this.store.state.boards.length < 2) return;
        this.store.stepBoard(step);
        this.reset();
        this.redraw();
    }

    closeOverlay(): void {
        clearInterval(this.accessTimer);
        Object.assign(this.v, {overlay: null, overlayQuery: '', overlayIndex: 0, boardOnly: false, boardGoto: false});
        this.redraw();
    }

    // ── Operations ──────────────────────────────────────────────────────────

    private pasteOptions(original: boolean) {
        return {original, template: this.v.tab === 'boards', cleanLinks: this.settings.cleanLinks, rejoinPdf: this.settings.rejoinPdf};
    }

    async paste(item: Item | undefined, original = false): Promise<void> {
        if (!item) return;
        if (!(await invoke<boolean>('accessibility_status')))
            return this.askAccess(item, original);
        try {
            await this.store.paste(item, this.pasteOptions(original));
            this.pastedTick();
        } catch (e) {
            if (String(e).includes('accessibility')) return this.askAccess(item, original);
            this.flash(this.w('flash.pasteFailed', {error: String(e)}));
        }
    }

    /** ↵: the focused copy, or every selected copy as one block. */
    pasteFocused(original: boolean): Promise<void> {
        if (this.v.marks.ids.size > 1)
            return this.pasteJoined('\n', original);
        const entry = this.focused;
        if (entry?.type === 'group') return this.paste(entry.items[0], original);
        return this.paste(itemsOf(entry)[0], original);
    }

    private askAccess(item: Item, original: boolean): void {
        Object.assign(this.v, {overlay: 'access', subject: item, pendingOriginal: original});
        clearInterval(this.accessTimer);
        this.accessTimer = window.setInterval(async () => {
            if (await invoke<boolean>('accessibility_status').catch(() => false))
                this.closeOverlay();
        }, ACCESS_POLL_MS);
        this.redraw();
    }

    openAccessSettings(): void {
        invoke('open_accessibility_settings').catch(e => console.error('pastille: settings', e));
    }

    async copyInstead(): Promise<void> {
        const item = this.v.subject;
        this.closeOverlay();
        if (item) await this.copy([item], this.v.pendingOriginal);
    }

    async copy(items = this.targets(), original = false): Promise<void> {
        const item = items[0];
        if (!item) return;
        try {
            await this.store.copy(item, this.pasteOptions(original));
            this.flash(this.w('flash.copied'));
        } catch (e) {
            this.flash(this.w('flash.pasteFailed', {error: String(e)}));
        }
    }

    /** Several copies, in the order shown, pasted as one block. */
    async pasteJoined(separator: string, original = false, items = this.targets()): Promise<void> {
        if (!items.length) return;
        if (!(await invoke<boolean>('accessibility_status')))
            return this.askAccess(items[0], original);
        try {
            await this.store.pasteJoined(items, separator, this.pasteOptions(original));
            this.v.marks = NO_MARKS;
            this.pastedTick();
        } catch (e) {
            this.flash(this.w('flash.pasteFailed', {error: String(e)}));
        }
    }

    async pasteRead(item: Item | undefined): Promise<void> {
        if (!item?.ocrText) return;
        if (!(await invoke<boolean>('accessibility_status')))
            return this.askAccess(item, false);
        try {
            await this.store.pasteRead(item);
            this.pastedTick();
        } catch (e) {
            this.flash(this.w('flash.pasteFailed', {error: String(e)}));
        }
    }

    /** ⌘O: the page a copy came from, or else its app. */
    async openSource(item = this.targets()[0]): Promise<void> {
        const url = item?.source?.url;
        const bundle = item?.app?.bundle;
        if (!url && !bundle) return this.flash(this.w('flash.noSource'));
        try {
            await invoke('open_source', {url: url ?? null, bundle: bundle ?? null});
        } catch (e) {
            this.flash(this.w('flash.pasteFailed', {error: String(e)}));
        }
    }

    forgetApp(item: Item | undefined): void {
        const bundle = item?.app?.bundle;
        if (!bundle) return;
        this.forget(() => this.store.forgetApp(bundle));
    }

    forgetDay(item: Item | undefined): void {
        if (item) this.forget(() => this.store.forgetDay(item.createdAt));
    }

    private forget(run: () => void): void {
        const before = this.store.state.items.length;
        run();
        this.v.marks = NO_MARKS;
        this.flash(this.w('flash.forgotten', {n: before - this.store.state.items.length, mod: MOD}));
    }

    /** Keeps the typed search as a board that fills itself. */
    saveSearch(): void {
        const query = this.v.query.trim();
        if (!query) return;
        this.store.saveSearch(query);
        this.v.tab = 'boards';
        this.v.query = '';
        this.reset();
        this.flash(this.w('flash.savedSearch', {board: query}));
    }

    remove(items = this.targets()): void {
        if (!items.length) return;
        const ids = items.map(i => i.id);
        if (this.v.tab === 'history') this.store.removeItems(ids);
        else if (typeof this.store.activeBoard.query === 'string') this.store.removeItems(ids);
        else this.store.unpin(this.store.activeBoard.id, ids);
        this.v.marks = NO_MARKS;
        this.flash(this.w('flash.deleted', {n: ids.length, mod: MOD}));
    }

    undo(): void {
        if (this.store.undo()) this.flash(this.w('flash.restored'));
    }

    keep(items = this.targets()): void {
        if (this.v.tab !== 'history' || !items.length) return;
        const starred = !items.every(i => i.starred);
        this.store.setStarred(items.map(i => i.id), starred);
        this.flash(this.w(starred ? 'flash.kept' : 'flash.unkept'));
    }

    selectAll(): void {
        this.v.marks = selectAll(this.v.marks, this.entries.flatMap(itemsOf).map(i => i.id));
        this.redraw();
    }

    pinTo(boardId: string): void {
        const items = this.v.boardOnly ? [] : this.targets();
        this.store.setActiveBoard(boardId);
        this.closeOverlay();
        if (!items.length) return;
        this.store.pinTo(boardId, items);
        const board = this.store.state.boards.find(b => b.id === boardId);
        this.v.marks = NO_MARKS;
        this.flash(this.w('flash.pinned', {board: board ? this.boardName(board) : ''}));
    }

    createBoardAndPin(name: string): void {
        const id = this.store.addBoard(name.trim());
        this.pinTo(id);
    }

    boardName(board: {id: string, name: string}): string {
        return board.name === 'Favoris' && board.id === 'favoris' ? this.w('board.default') : board.name;
    }

    async saveEdit(text: string): Promise<void> {
        const item = this.v.subject;
        if (!item) return;
        const edited = await this.store.edit(item, text);
        this.closeOverlay();
        await this.paste(edited);
    }

    exclude(app: SourceApp | undefined): void {
        if (!app) return;
        this.saveSettings(excludeApp(this.settings, app));
        this.flash(this.w('flash.excluded', {app: app.name}));
    }

    allow(bundle: string): void {
        this.saveSettings(allowApp(this.settings, bundle));
    }

    pause(pause: Pause): void {
        const until = pauseEnd(pause, Date.now());
        this.saveSettings({...this.settings, pausedUntil: until});
        clearTimeout(this.pauseTimer);
        this.pauseTimer = window.setTimeout(() => { this.syncTray(); this.redraw(); }, until - Date.now() + 1000);
        this.flash(this.w('flash.paused', {time: this.pausedUntilText()}));
    }

    resume(): void {
        clearTimeout(this.pauseTimer);
        this.saveSettings({...this.settings, pausedUntil: 0});
        this.flash(this.w('flash.resumed'));
    }

    /** The menu bar's entry: a pause of one hour, or recording again. */
    togglePause(): void {
        if (this.paused) this.resume();
        else this.pause('1h');
    }

    run(c: Command): void {
        switch (c.kind) {
        case 'close': invoke('hide_window'); break;
        case 'unmark': this.v.marks = NO_MARKS; this.redraw(); break;
        case 'closeOverlay': this.closeOverlay(); break;
        case 'move':
            this.v.focus = Math.max(0, Math.min(this.entries.length - 1, this.v.focus + c.step));
            this.redraw(); break;
        case 'extend': {
            const to = Math.max(0, Math.min(this.entries.length - 1, this.v.focus + c.step));
            this.v.marks = this.markRange(this.v.focus, to);
            this.v.focus = to;
            this.redraw(); break;
        }
        case 'paste': this.pasteFocused(c.original); break;
        case 'pasteNth': this.paste(itemsOf(this.entries[c.index])[0]); break;
        case 'openSource': this.openSource(); break;
        case 'selectAll': this.selectAll(); break;
        case 'delete': this.remove(); break;
        case 'undo': this.undo(); break;
        case 'keep': this.keep(); break;
        case 'copy': this.copy(); break;
        case 'open': this.open(c.overlay); break;
        case 'tab': this.setTab(TABS[(TABS.indexOf(this.v.tab) + c.step + TABS.length) % TABS.length]); break;
        case 'focusSearch': {
            const input = document.getElementById('q') as HTMLInputElement | null;
            input?.focus();
            input?.select();
            break;
        }
        case 'board': this.stepBoard(c.step); break;
        case 'unfold': this.setFold(true); break;
        case 'fold': this.setFold(false); break;
        }
    }
}
