// SPDX-License-Identifier: GPL-2.0-or-later
// The palette's state and every operation on it; the keyboard, ⌘K and the mouse all come here.

import {invoke} from '@tauri-apps/api/core';

import {flatten, historySections, itemsOf, plainSection, type Entry, type Section} from './entries';
import {TIPS, words, type Words} from './i18n';
import type {Command, Overlay} from './keys';
import {NO_MARKS, extend, keepShown, selectAll, toggle, type Marks} from './selection';
import {allowApp, excludeApp, normalizeSettings} from './settings';
import {Store} from './store';
import type {Item, Settings, SourceApp, Tab} from './types';

export const MAC = typeof navigator !== 'undefined' && navigator.platform.startsWith('Mac');
export const MOD = MAC ? '⌘' : 'Ctrl+';

/** The other side of a capture to paste instead of the default. */
export type PasteForm = 'image' | 'text';

const TABS: Tab[] = ['history', 'boards', 'stack'];
const FLASH_MS = 1800;
const OPEN_SAMPLES = 20;
const SLOW_OPEN_MS = 400;
const ACCESS_POLL_MS = 1000;

export interface ViewState {
    tab: Tab;
    kind: string;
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
    flash: string | null;
    tip: number;
    ignored: {day: string, secret: number, excluded: number};
    openTimes: number[];
    shortcuts: [string, string];
    /** The capture shortcut is held by another app and could not be registered. */
    captureTaken: boolean;
}

const today = () => new Date().toDateString();

export class Palette {
    readonly store = new Store();
    settings: Settings = normalizeSettings({});
    v: ViewState = {
        tab: 'history', kind: 'all', query: '', focus: 0, marks: NO_MARKS, unfolded: new Set(),
        overlay: null, overlayQuery: '', overlayIndex: 0, subject: null, pendingOriginal: false, boardOnly: false,
        flash: null, tip: Date.now() % TIPS.length, ignored: {day: today(), secret: 0, excluded: 0},
        openTimes: [], shortcuts: ['', ''], captureTaken: false,
    };
    sections: Section[] = [];
    entries: Entry[] = [];
    private flashTimer = 0;
    private accessTimer = 0;
    private lastStack = -1;

    constructor(readonly redraw: () => void) {}

    get w(): Words {
        return words(this.settings.lang);
    }

    /** Recomputes what the list shows; called before each drawing. */
    refresh(): void {
        const {store, v} = this;
        this.sections = v.tab === 'history'
            ? historySections(store.state.items, {text: v.query, kind: v.kind, unfolded: v.unfolded})
            : plainSection(v.tab === 'stack' ? store.state.stack : store.activeBoard.items, v.query);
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
        this.v.captureTaken = await invoke<boolean>('capture_taken').catch(() => false);
    }

    async saveSettings(next: Settings): Promise<void> {
        this.settings = next;
        this.redraw();
        try {
            this.settings = normalizeSettings(await invoke('save_settings', {settings: next}));
            this.v.shortcuts = await invoke<[string, string]>('shortcuts');
            this.v.captureTaken = await invoke<boolean>('capture_taken');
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
            open: w('tray.open'), captureText: w('tray.captureText'), captureImage: w('tray.captureImage'),
            pause: this.settings.paused ? w('tray.resume') : w('tray.pause'), settings: w('tray.settings'), quit: w('tray.quit'),
        };
        invoke('tray_labels', {labels}).catch(e => console.error('pastille: tray labels', e));
    }

    /** Tells the menu bar how many copies wait in the stack, and that a paste happened. */
    trayState(pasted = false): void {
        const stack = this.store.state.stack.length;
        if (!pasted && stack === this.lastStack)
            return;
        this.lastStack = stack;
        invoke('tray_state', {stack, pasted}).catch(e => console.error('pastille: tray state', e));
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
        Object.assign(this.v, {tab: 'history', query: '', kind: 'all', unfolded: new Set()});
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

    setKind(kind: string): void {
        Object.assign(this.v, {kind, focus: 0});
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

    closeOverlay(): void {
        clearInterval(this.accessTimer);
        Object.assign(this.v, {overlay: null, overlayQuery: '', overlayIndex: 0, boardOnly: false});
        this.redraw();
    }

    // ── Operations ──────────────────────────────────────────────────────────

    private pasteOptions(original: boolean, form?: PasteForm) {
        return {
            original, template: this.v.tab === 'boards', cleanLinks: this.settings.cleanLinks, rejoinPdf: this.settings.rejoinPdf,
            asImage: form === 'image', asText: form === 'text',
        };
    }

    async paste(item: Item | undefined, original = false, form?: PasteForm): Promise<void> {
        if (!item) return;
        if (!(await invoke<boolean>('accessibility_status')))
            return this.askAccess(item, original);
        try {
            if (this.v.tab === 'stack')
                await this.store.pasteFromStack(this.pasteOptions(original, form), item.id);
            else
                await this.store.paste(item, this.pasteOptions(original, form));
            this.trayState(true);
        } catch (e) {
            if (String(e).includes('accessibility')) return this.askAccess(item, original);
            this.flash(this.w('flash.pasteFailed', {error: String(e)}));
        }
    }

    /** `form` pastes the other side of a capture: its image, or the text read in an image. */
    pasteFocused(original: boolean, form?: PasteForm): Promise<void> {
        const entry = this.focused;
        if (entry?.type === 'group') return this.paste(entry.items[0], original, form);
        return this.paste(itemsOf(entry)[0], original, form);
    }

    /** A capture needs the Screen Recording permission: say why, then open the right pane. */
    askScreenRecording(): void {
        Object.assign(this.v, {overlay: 'screen', subject: null});
        this.redraw();
    }

    openScreenRecordingSettings(): void {
        invoke('open_screen_recording_settings').catch(e => console.error('pastille: settings', e));
        this.closeOverlay();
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

    stack(items = this.targets()): void {
        if (!items.length || this.v.tab === 'stack') return;
        this.store.pushStack(items);
        this.v.marks = NO_MARKS;
        this.flash(this.w('flash.stacked', {n: this.store.state.stack.length}));
    }

    remove(items = this.targets()): void {
        if (!items.length) return;
        const ids = items.map(i => i.id);
        if (this.v.tab === 'history') this.store.removeItems(ids);
        else if (this.v.tab === 'stack') this.store.removeFromStack(ids);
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

    togglePause(): void {
        this.saveSettings({...this.settings, paused: !this.settings.paused});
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
        case 'stack': this.stack(); break;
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
        case 'unfold': this.setFold(true); break;
        case 'fold': this.setFold(false); break;
        }
    }
}
