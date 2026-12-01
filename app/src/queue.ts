// SPDX-License-Identifier: MIT
// Pasting copies one by one: the first goes at once, then each paste key the person presses in any
// app (⌘V, Ctrl+V) sends the next one. There is no mode to leave: the queue ends by itself after
// its last copy, at the next copy the person makes, or after two minutes without a paste, and says
// which beside the menu bar icon for a moment.
//
// The next copy waits on the clipboard before the key is pressed: a copy written just before its
// paste key may not have reached the app yet (Wayland sends the clipboard to an app on its own
// time), while one written a moment after the last paste has had all that moment to get there.

import type {Words} from './i18n.ts';

export const QUEUE_IDLE_MS = 2 * 60_000;
/** After a paste, time for the app to read the clipboard before the next copy replaces it. */
export const PRELOAD_MS = 350;
/** How long the end of a queue stays beside the menu bar icon. */
export const END_SHOWN_MS = 3000;

/** Why a queue ended: its last copy was pasted, the person copied something, or two minutes passed. */
type QueueEnd = 'last' | 'copied' | 'idle';

/** What the menu bar shows: how far the queue is ("2/4"), then for a moment how it ended. */
export type QueueProgress =
    | {state: 'pasting', done: number, total: number}
    | {state: 'ended', done: number, total: number, end: QueueEnd};

/** The words beside the menu bar icon, the same on macOS and GNOME. */
export function queueLabel(progress: QueueProgress, w: Words): string {
    const count = `${progress.done}/${progress.total}`;
    switch (progress.state) {
    case 'pasting': return count;
    case 'ended': return w(`queue.${progress.end}`, {count});
    default: return progress satisfies never;
    }
}

export interface QueueDeps<T> {
    /** Writes the copy on the clipboard, then presses the paste key. */
    paste(item: T): Promise<void>;
    /** Presses the paste key: the copy is on the clipboard already. */
    pasteLoaded(item: T): Promise<void>;
    /** Writes the copy on the clipboard, without pasting it. */
    preload(item: T): Promise<void>;
    /** Pastille takes the paste key while on: the native side sends `paste-key` instead of pasting. */
    arm(on: boolean): void;
    show(progress: QueueProgress | null): void;
    setTimer(fn: () => void, ms: number): unknown;
    clearTimer(id: unknown): void;
}

export class PasteQueue<T> {
    private items: readonly T[] = [];
    private done = 0;
    private armed = false;
    /** The copy that waits on the clipboard, if any. */
    private loaded: T | null = null;
    private idleTimer: unknown = null;
    private preloadTimer: unknown = null;
    private endTimer: unknown = null;
    private readonly deps: QueueDeps<T>;

    constructor(deps: QueueDeps<T>) {
        this.deps = deps;
    }

    get active(): boolean {
        return this.done < this.items.length;
    }

    /** Pastes the first copy now and keeps the others for the paste key. Replaces a queue in progress. */
    async start(items: readonly T[]): Promise<void> {
        this.stop();
        this.items = [...items];
        await this.next();
    }

    /** Pastes the next copy; false when there is none. */
    async next(): Promise<boolean> {
        if (!this.active) return false;
        const item = this.items[this.done];
        const loaded = this.loaded === item;
        // Counted before the paste, so two keys pressed quickly send two different copies.
        this.done += 1;
        this.loaded = null;
        this.clear('preloadTimer');
        try {
            await (loaded ? this.deps.pasteLoaded(item) : this.deps.paste(item));
        } catch (e) {
            this.stop();
            throw e;
        }
        if (!this.active) {
            this.stop('last');
            return true;
        }
        if (!this.armed) {
            this.armed = true;
            this.deps.arm(true);
        }
        this.deps.show({state: 'pasting', done: this.done, total: this.items.length});
        this.restartIdle();
        this.schedulePreload();
        return true;
    }

    /** The person copied something else: the paste key is theirs again. */
    copied(): void {
        this.stop('copied');
    }

    /** Ends the queue; with an `end`, says it for a moment beside the icon. */
    stop(end?: QueueEnd): void {
        this.clear('idleTimer');
        this.clear('preloadTimer');
        this.clear('endTimer');
        const wasArmed = this.armed;
        const {done} = this;
        const total = this.items.length;
        this.items = [];
        this.done = 0;
        this.loaded = null;
        if (!wasArmed) return;
        this.armed = false;
        this.deps.arm(false);
        if (!end) {
            this.deps.show(null);
            return;
        }
        this.deps.show({state: 'ended', done, total, end});
        this.endTimer = this.deps.setTimer(() => {
            this.endTimer = null;
            this.deps.show(null);
        }, END_SHOWN_MS);
    }

    private schedulePreload(): void {
        const item = this.items[this.done];
        this.preloadTimer = this.deps.setTimer(() => {
            this.preloadTimer = null;
            if (this.items[this.done] !== item) return;
            this.deps.preload(item)
                .then(() => { if (this.items[this.done] === item) this.loaded = item; })
                .catch(e => console.error('pastille: next copy not put on the clipboard', e));
        }, PRELOAD_MS);
    }

    private restartIdle(): void {
        this.clear('idleTimer');
        this.idleTimer = this.deps.setTimer(() => {
            this.idleTimer = null;
            this.stop('idle');
        }, QUEUE_IDLE_MS);
    }

    private clear(which: 'idleTimer' | 'preloadTimer' | 'endTimer'): void {
        if (this[which] !== null) this.deps.clearTimer(this[which]);
        this[which] = null;
    }
}
