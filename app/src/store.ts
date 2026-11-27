// SPDX-License-Identifier: GPL-2.0-or-later
// App state: the shared core's logic, saved to a local file by the Rust side.

import {invoke} from '@tauri-apps/api/core';
import * as M from '@clipdeck/core/model';
import {classify} from '@clipdeck/core/classify';
import {expandTemplate} from '@clipdeck/core/template';

import type {Clip, Item, State} from './types';

const HISTORY_SIZE = 300;
const SAVE_DELAY_MS = 400;
const OCR_LANGS = 'fra+eng';

type Listener = () => void;

export class Store {
    state: State = M.emptyState();
    paused = readFlag('clipdeck.paused');
    activeBoardId: string;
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
                .catch(e => console.error('clipdeck: save failed', e));
        }, SAVE_DELAY_MS);
    }

    get activeBoard() {
        return this.state.boards.find(b => b.id === this.activeBoardId) ?? this.state.boards[0];
    }

    addClip(clip: Clip): void {
        if (this.paused)
            return;
        const kind = clip.kind === 'image' ? 'image' : classify({text: clip.text});
        const item: Item = {...clip, kind, id: crypto.randomUUID(), createdAt: Date.now()};
        const known = this.state.items.some(i => i.hash === item.hash);
        this.update(M.addItem(this.state, item, HISTORY_SIZE));
        if (item.kind === 'image' && item.imagePath && !known)
            this.runOcr(this.state.items[0]);
    }

    private async runOcr(item: Item): Promise<void> {
        try {
            const text = await invoke<string>('ocr', {path: item.imagePath, langs: OCR_LANGS});
            if (text)
                this.update(M.setOcr(this.state, item.id, text));
        } catch (e) {
            console.error('clipdeck: OCR failed', e);
        }
    }

    async paste(item: Item, template = false): Promise<void> {
        const text = template && item.text
            ? expandTemplate(item.text, {clipboard: this.state.items[0]?.text ?? ''})
            : item.text;
        const imagePath = item.kind === 'image' ? item.imagePath : undefined;
        await invoke('paste', {text, imagePath});
    }

    /** Puts the item on the clipboard without pasting it anywhere. */
    async copy(item: Item): Promise<void> {
        const imagePath = item.kind === 'image' ? item.imagePath : undefined;
        await invoke('copy', {text: item.text, imagePath});
    }

    async pasteFromStack(id?: string): Promise<boolean> {
        const item = this.state.stack.find(i => i.id === (id ?? this.state.stack[0]?.id));
        if (!item)
            return false;
        this.update(M.removeFromStack(this.state, item.id));
        await this.paste(item, true);
        return true;
    }

    toggleStar = (id: string) => this.update(M.toggleStar(this.state, id));
    setStarred = (ids: string[], starred: boolean) => this.update(M.setStarred(this.state, ids, starred));
    removeItems = (ids: string[]) => this.remove(M.removeItems(this.state, ids));
    clearHistory = () => this.remove(M.clearHistory(this.state));
    pin = (items: Item[]) => this.update(items.reduce(
        (state, item) => M.pinToBoard(state, this.activeBoard.id, item, crypto.randomUUID()), this.state));
    unpin = (boardId: string, ids: string[]) => this.remove(M.unpinItems(this.state, boardId, ids));
    pushStack = (items: Item[]) => this.update(items.reduce(
        (state, item) => M.pushStack(state, item, crypto.randomUUID()), this.state));
    removeFromStack = (ids: string[]) => this.remove(M.removeStackItems(this.state, ids));
    clearStack = () => this.remove(M.clearStack(this.state));

    setActiveBoard(id: string): void {
        this.activeBoardId = id;
        this.emit();
    }

    addBoard(name: string): void {
        const id = crypto.randomUUID();
        this.activeBoardId = id;
        this.update(M.addBoard(this.state, id, name));
    }

    removeBoard(id: string): void {
        this.remove(M.removeBoard(this.state, id));
        this.activeBoardId = this.state.boards[0].id;
        this.emit();
    }

    async addSnippet(text: string): Promise<void> {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
        const item: Item = {id: crypto.randomUUID(), kind: 'text', text, hash, createdAt: Date.now()};
        this.update(M.pinToBoard(this.state, this.activeBoard.id, item, item.id));
    }

    togglePause(): void {
        this.paused = !this.paused;
        writeFlag('clipdeck.paused', this.paused);
        this.emit();
    }
}

function readFlag(key: string): boolean {
    try {
        return localStorage.getItem(key) === '1';
    } catch {
        return false;
    }
}

function writeFlag(key: string, value: boolean): void {
    try {
        localStorage.setItem(key, value ? '1' : '0');
    } catch {
        console.warn('clipdeck: storage unavailable, the setting holds for this session only');
    }
}
