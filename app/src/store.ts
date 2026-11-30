// SPDX-License-Identifier: MIT
// App state: the shared core's logic, saved to a local file by the Rust side.

import {invoke} from './native';
import * as M from '@pastille/core/model';
import {classify} from '@pastille/core/classify';
import {expandTemplate} from '@pastille/core/template';
import {titleFromModel, wantsModelTitle} from '@pastille/core/autotitle';
import {joinForPaste, prepareForPaste} from '@pastille/core/tidy';
import {prune} from '@pastille/core/retention';

import {imageFileOf} from './images';
import type {Clip, Item, PasteContent, State} from './types';

const HISTORY_SIZE = 500;
/** How many deletions ⌘Z can walk back through in one session. */
const UNDO_DEPTH = 50;
const SAVE_DELAY_MS = 400;
const OCR_LANGS = 'fra+eng';
/** What Vision reads in a copy: its image, or the one image file copied; null for anything else. */
function ocrSource(item: Item): {command: 'ocr' | 'ocr_file', path: string} | null {
    if (item.kind === 'image' && item.imagePath) return {command: 'ocr', path: item.imagePath};
    const file = imageFileOf(item);
    return file ? {command: 'ocr_file', path: file} : null;
}

type Listener = () => void;

/** How many long copies already in the history are named when the palette starts. */
const TITLE_BACKLOG = 30;
/**
 * What the model reads of a copy: the start says what it is. Its context holds 4,096 tokens, and
 * 3,000 characters of code already came to 4,091.
 */
const TITLE_INPUT_CHARS = 1200;

export interface PasteOptions {
    original?: boolean;
    template?: boolean;
    cleanLinks?: boolean;
    rejoinPdf?: boolean;
    tidyAi?: boolean;
    /** The bundle identifier of the app the paste goes to. */
    target?: string;
}

export interface Retention {
    keepDays: number;
    hideSecrets: boolean;
}

async function sha256(text: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export class Store {
    state: State = M.emptyState();
    activeBoardId: string;
    /** A pasted one-time code is forgotten (follows the setting that hides secrets). */
    forgetOneTime = true;
    /** Boards in the order they were last pinned to, most recent first. */
    recentBoards: string[] = [];
    /** The states before each deletion of the session, the latest last, for ⌘Z. */
    private undoStack: readonly State[] = [];
    private listeners: Listener[] = [];
    private saveTimer = 0;

    constructor() {
        this.activeBoardId = this.state.boards[0].id;
    }

    async load(): Promise<void> {
        const loaded = M.loadState(await invoke<string>('load_state'));
        const adopted = M.adoptKept(loaded, () => crypto.randomUUID());
        if (adopted === loaded)
            this.state = loaded;
        else
            this.update(adopted);
        this.activeBoardId = this.state.boards[0].id;
        this.emit();
    }

    onChange(fn: Listener): void {
        this.listeners.push(fn);
    }

    private emit(): void {
        for (const fn of this.listeners) fn();
    }

    private remove(state: State): void {
        this.undoStack = [...this.undoStack, this.state].slice(-UNDO_DEPTH);
        this.update(state);
    }

    get canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    /** Brings back what the latest deletion removed; called again, the one before. */
    undo(): boolean {
        const previous = this.undoStack[this.undoStack.length - 1];
        if (!previous)
            return false;
        this.undoStack = this.undoStack.slice(0, -1);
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
        this.forgetOneTime = rules.hideSecrets;
        const next = prune(this.state, {now, ...rules});
        if (next !== this.state)
            this.update(next);
    }

    addClip(clip: Clip): void {
        const kind = clip.kind === 'text' ? classify({text: clip.text}) : clip.kind;
        const {copiedAt, ...rest} = clip;
        const item: Item = {...rest, kind, id: crypto.randomUUID(), createdAt: copiedAt ?? Date.now()};
        const known = this.state.items.some(i => i.hash === item.hash);
        this.update(M.addItem(this.state, item, HISTORY_SIZE));
        if (ocrSource(item) && !known)
            this.runOcr(this.state.items[0]);
        else if (!known)
            void this.askTitle(this.state.items[0]).then(answered => answered ? this.nameUntitled() : undefined);
    }

    /** Whether the on-device model can name copies; off (no Apple Intelligence), none is asked about. */
    titlesOn = false;

    /** The backlog being named, if one is: a second call joins it instead of asking twice. */
    private naming: Promise<void> | null = null;

    /**
     * Names, one at a time, the most recent long copies never named. Stops at the first the model
     * cannot answer now: the rest wait for the next launch or the next copy it names.
     */
    nameUntitled(limit = TITLE_BACKLOG): Promise<void> {
        this.naming ??= (async () => {
            const waiting = this.state.items.filter(wantsModelTitle).slice(0, limit);
            for (const item of waiting)
                if (!await this.askTitle(item))
                    break;
        })().finally(() => { this.naming = null; });
        return this.naming;
    }

    /**
     * Asks the model to name a long copy no rule names. Whether it answered: an answer, even empty,
     * is kept (empty marks the copy asked); none (null, the model could not answer now) leaves the
     * copy to ask again.
     */
    private async askTitle(item: Item | undefined): Promise<boolean> {
        if (!this.titlesOn || !item || !wantsModelTitle(item))
            return false;
        try {
            const title = titleFromModel(await invoke<string | null>('title', {text: item.text.slice(0, TITLE_INPUT_CHARS)}));
            if (title === undefined)
                return false;
            if (this.state.items.some(i => i.id === item.id && i.text === item.text))
                this.update(M.setTitle(this.state, item.id, title));
            return true;
        } catch (e) {
            console.error('pastille: title failed', e);
            return false;
        }
    }

    /** Whether an engine reads images; off, nothing is marked as read, so a later engine reads all. */
    ocrOn = false;

    /** Reads, one at a time, the images (and image files) never read: an empty text marks one read without text. */
    async readUnreadImages(): Promise<void> {
        const unread = this.state.items.filter(i => ocrSource(i) && i.ocrText === undefined);
        for (const item of unread)
            await this.runOcr(item);
    }

    private async runOcr(item: Item): Promise<void> {
        const source = ocrSource(item);
        if (!this.ocrOn || !source)
            return;
        try {
            const text = await invoke<string>(source.command, {path: source.path, langs: OCR_LANGS});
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

    /** Pastes into the previous app; a pasted history item counts one more use and moves to the top. */
    async paste(item: Item, options: PasteOptions = {}): Promise<void> {
        await invoke('paste', {clip: this.content(item, options)});
        this.update(M.recordPaste(this.state, item.id, Date.now(), {forgetOneTime: this.forgetOneTime}));
    }

    /** Presses the paste key for a copy put on the clipboard earlier (`copy`); it counts one more use. */
    async pasteLoaded(item: Item): Promise<void> {
        await invoke('press_paste');
        this.update(M.recordPaste(this.state, item.id, Date.now(), {forgetOneTime: this.forgetOneTime}));
    }

    /** Pastes the text read in an image instead of the image. */
    async pasteRead(item: Item): Promise<void> {
        if (!item.ocrText)
            return;
        await invoke('paste', {clip: {text: item.ocrText}});
        this.update(M.recordPaste(this.state, item.id, Date.now(), {forgetOneTime: this.forgetOneTime}));
    }

    /** Pastes several copies as one block, joined by `separator`. */
    async pasteJoined(items: Item[], separator: string, options: PasteOptions = {}): Promise<void> {
        await invoke('paste', {clip: joinForPaste(items, separator, options)});
        const now = Date.now();
        this.update(items.reduce((state, item) => M.recordPaste(state, item.id, now, {forgetOneTime: this.forgetOneTime}), this.state));
    }

    async copy(item: Item, options: PasteOptions = {}): Promise<void> {
        await invoke('copy', {clip: this.content(item, options)});
    }

    async edit(item: Item, text: string): Promise<Item> {
        const hash = await sha256(text);
        this.update(M.editItem(this.state, item.id, text, hash));
        return this.state.items.find(i => i.id === item.id) ?? {...item, text, hash};
    }

    removeItems = (ids: string[]) => this.remove(M.removeItems(this.state, ids));
    clearHistory = () => this.remove(M.clearHistory(this.state));
    unpin = (boardId: string, ids: string[]) => this.remove(M.unpinItems(this.state, boardId, ids));
    forgetApp = (bundle: string) => this.remove(M.forgetApp(this.state, bundle));
    forgetDay = (ts: number) => this.remove(M.forgetDay(this.state, ts));

    /** What the active board shows: its pins, or what its saved search finds now. */
    get activeItems(): Item[] {
        return M.boardItems(this.state, this.activeBoard);
    }

    /** Every pinned copy, once each: the copies of the boards, without the saved searches. */
    get favouriteItems(): Item[] {
        const seen = new Set<string>();
        return this.pinnableBoards.flatMap(b => b.items).filter(i => {
            if (seen.has(i.hash)) return false;
            seen.add(i.hash);
            return true;
        });
    }

    /** The contents of the favourites, by hash: a history copy of a favourite is one too. */
    get favouriteHashes(): ReadonlySet<string> {
        return new Set(this.favouriteItems.map(i => i.hash));
    }

    /** Whether a copy is a favourite: its template is then expanded on paste. */
    isFavourite(item: Item): boolean {
        return this.favouriteHashes.has(item.hash);
    }

    /** The board ⌘T adds to: Favorites; once deleted, the board added to last. */
    get favouriteBoardId(): string {
        return this.pinnableBoards.find(b => b.id === M.DEFAULT_BOARD_ID)?.id
            ?? this.boardsByUse()[0]?.id ?? M.DEFAULT_BOARD_ID;
    }

    /** Boards that copies can be pinned to: saved searches fill themselves. */
    get pinnableBoards() {
        return this.state.boards.filter(b => typeof b.query !== 'string');
    }

    saveSearch(query: string): string {
        const id = crypto.randomUUID();
        this.activeBoardId = id;
        this.update(M.addSavedSearch(this.state, id, query.trim(), query.trim()));
        return id;
    }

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
        return [...this.pinnableBoards].sort((a, b) => rank(a.id) - rank(b.id));
    }

    setActiveBoard(id: string): void {
        this.activeBoardId = id;
        this.emit();
    }

    /** The board before or after the active one, in the order of the board menu, round the end. */
    stepBoard(step: 1 | -1): void {
        const boards = this.state.boards;
        const at = boards.findIndex(b => b.id === this.activeBoard.id);
        this.setActiveBoard(boards[(at + step + boards.length) % boards.length].id);
    }

    /** Opens a board chosen by name; it comes first in the picker next time. */
    goToBoard(id: string): void {
        this.recentBoards = [id, ...this.recentBoards.filter(b => b !== id)];
        this.setActiveBoard(id);
    }

    /** Every board, saved searches included, the most recently used first. */
    allBoardsByUse() {
        const rank = (id: string) => {
            const i = this.recentBoards.indexOf(id);
            return i === -1 ? Number.MAX_SAFE_INTEGER : i;
        };
        return [...this.state.boards].sort((a, b) => rank(a.id) - rank(b.id));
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
        if (typeof this.activeBoard.query === 'string')
            return;
        const hash = await sha256(text);
        const item: Item = {id: crypto.randomUUID(), kind: 'text', text, hash, createdAt: Date.now()};
        this.update(M.pinToBoard(this.state, this.activeBoard.id, item, item.id));
    }
}
