// SPDX-License-Identifier: GPL-2.0-or-later
// App state: the shared core's logic, saved to a local file by the Rust side.

import {invoke} from '@tauri-apps/api/core';
import * as M from '@clipdeck/core/model';
import {classify} from '@clipdeck/core/classify';
import {expandTemplate} from '@clipdeck/core/template';
import {prepareForPaste} from '@clipdeck/core/tidy';
import {prune} from '@clipdeck/core/retention';

import type {Clip, Item, PasteContent, State} from './types';

const HISTORY_SIZE = 500;
const SAVE_DELAY_MS = 400;
const OCR_LANGS = 'fra+eng';

type Listener = () => void;

export interface PasteOptions {
    original?: boolean;
    template?: boolean;
    cleanLinks?: boolean;
    rejoinPdf?: boolean;
    /** Paste the image a capture was read from. */
    asImage?: boolean;
    /** Paste the text read in an image. */
    asText?: boolean;
}

export interface Retention {
    keepDays: number;
    hideSecrets: boolean;
}

export async function sha256(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export class Store {
    state: State = M.emptyState();
    activeBoardId: string;
    /** Boards in the order they were last pinned to, most recent first. */
    recentBoards: string[] = [];
    /** The state before the last deletion, for ⌘Z. */
    private beforeDelete: State | null = null;
    private listeners: Listener[] = [];
    private saveTimer = 0;

    constructor() {
        this.activeBoardId = this.state.boards[0].id;
    }

    async load(): Promise<void> {
        this.state = M.loadState(await invoke<string>('load_state'));
        this.activeBoardId = this.state.boards[0].id;
        this.emit();
    }

    onChange(fn: Listener): void {
        this.listeners.push(fn);
    }

    private emit(): void {
        this.listeners.forEach(fn => fn());
    }

    private remove(state: State): void {
        this.beforeDelete = this.state;
        this.update(state);
    }

    get canUndo(): boolean {
        return this.beforeDelete !== null;
    }

    undo(): boolean {
        const previous = this.beforeDelete;
        if (!previous)
            return false;
        this.beforeDelete = null;
        this.update(previous);
        return true;
    }

    private update(state: State): void {
        this.state = state;
        this.emit();
        clearTimeout(this.saveTimer);
        this.saveTimer = window.setTimeout(() => {
            const images = [...M.referencedImages(this.state)] as string[];
            invoke('save_state', {json: JSON.stringify(this.state), images})
                .catch(e => console.error('pastille: save failed', e));
        }, SAVE_DELAY_MS);
    }

    get activeBoard() {
        return this.state.boards.find(b => b.id === this.activeBoardId) ?? this.state.boards[0];
    }

    /** Forgets what the retention rules say has expired. */
    applyRetention(rules: Retention, now = Date.now()): void {
        const next = prune(this.state, {now, ...rules});
        if (next !== this.state)
            this.update(next);
    }

    addClip(clip: Clip): void {
        const kind = clip.kind === 'text' ? classify({text: clip.text}) : clip.kind;
        const item: Item = {...clip, kind, id: crypto.randomUUID(), createdAt: Date.now()};
        const known = this.state.items.some(i => i.hash === item.hash);
        this.update(M.addItem(this.state, item, HISTORY_SIZE));
        if (item.kind === 'image' && item.imagePath && !known && !item.capture)
            this.runOcr(this.state.items[0]);
    }

    private async runOcr(item: Item): Promise<void> {
        try {
            const text = await invoke<string>('ocr', {path: item.imagePath, langs: OCR_LANGS});
            if (text)
                this.update(M.setOcr(this.state, item.id, text));
        } catch (e) {
            console.error('pastille: OCR failed', e);
        }
    }

    content(item: Item, options: PasteOptions = {}): PasteContent {
        const clip = prepareForPaste(item, options);
        if (options.template && !options.original && clip.text)
            return {...clip, text: expandTemplate(clip.text, {clipboard: this.state.items[0]?.text ?? ''})};
        return clip;
    }

    /** Pastes into the previous app; a pasted history item moves to the top. */
    async paste(item: Item, options: PasteOptions = {}): Promise<void> {
        await invoke('paste', {clip: this.content(item, options)});
        if (this.state.items.some(i => i.id === item.id))
            this.update(M.addItem(this.state, {...item, createdAt: Date.now()}, HISTORY_SIZE));
    }

    async copy(item: Item, options: PasteOptions = {}): Promise<void> {
        await invoke('copy', {clip: this.content(item, options)});
    }

    async pasteFromStack(options: PasteOptions = {}, id?: string): Promise<boolean> {
        const item = this.state.stack.find(i => i.id === (id ?? this.state.stack[0]?.id));
        if (!item)
            return false;
        await invoke('paste', {clip: this.content(item, {...options, template: true})});
        this.update(M.removeFromStack(this.state, item.id));
        return true;
    }

    async edit(item: Item, text: string): Promise<Item> {
        const hash = await sha256(text);
        this.update(M.editItem(this.state, item.id, text, hash));
        return this.state.items.find(i => i.id === item.id) ?? {...item, text, hash};
    }

    toggleStar = (id: string) => this.update(M.toggleStar(this.state, id));
    setStarred = (ids: string[], starred: boolean) => this.update(M.setStarred(this.state, ids, starred));
    removeItems = (ids: string[]) => this.remove(M.removeItems(this.state, ids));
    clearHistory = () => this.remove(M.clearHistory(this.state));
    unpin = (boardId: string, ids: string[]) => this.remove(M.unpinItems(this.state, boardId, ids));
    pushStack = (items: Item[]) => this.update(items.reduce(
        (state, item) => M.pushStack(state, item, crypto.randomUUID()), this.state));
    removeFromStack = (ids: string[]) => this.remove(M.removeStackItems(this.state, ids));
    clearStack = () => this.remove(M.clearStack(this.state));

    pinTo(boardId: string, items: Item[]): void {
        this.recentBoards = [boardId, ...this.recentBoards.filter(id => id !== boardId)];
        this.update(items.reduce((state, item) => M.pinToBoard(state, boardId, item, crypto.randomUUID()), this.state));
    }

    /** Boards with the most recently used first. */
    boardsByUse() {
        const rank = (id: string) => {
            const i = this.recentBoards.indexOf(id);
            return i === -1 ? Number.MAX_SAFE_INTEGER : i;
        };
        return [...this.state.boards].sort((a, b) => rank(a.id) - rank(b.id));
    }

    setActiveBoard(id: string): void {
        this.activeBoardId = id;
        this.emit();
    }

    addBoard(name: string): string {
        const id = crypto.randomUUID();
        this.activeBoardId = id;
        this.update(M.addBoard(this.state, id, name));
        return id;
    }

    removeBoard(id: string): void {
        this.remove(M.removeBoard(this.state, id));
        this.activeBoardId = this.state.boards[0].id;
        this.emit();
    }

    async addSnippet(text: string): Promise<void> {
        const hash = await sha256(text);
        const item: Item = {id: crypto.randomUUID(), kind: 'text', text, hash, createdAt: Date.now()};
        this.update(M.pinToBoard(this.state, this.activeBoard.id, item, item.id));
    }
}
