// SPDX-License-Identifier: MIT
// The palette without a screen, for the native macOS app: the same Palette as the web interface,
// run by JavaScriptCore. The native side draws `view()` with AppKit and sends back what the user
// does: keys, typing, clicks. Every feature of the palette is the same code on both sides.

import {actionRows, boardRows, helpRows} from './choices';
import {Palette} from './controller';
import type {Press} from './keys';
import {routeKey, type Where} from './routing';
import {excludeApp, isApp, median, normalizeSettings} from './settings';
import {start} from './startup';
import type {Tab} from './types';
import {forgetSearches} from '@pastille/core/query';

import {forgetEntries} from './entries';
import {rows, type RowWindow} from './rowlist';
import {viewModel} from './viewmodel';

/** What the native side provides: a way to be told the palette changed. */
interface Native {
    redraw(): void;
}

declare const __native: Native;

let scheduled = false;
const p = new Palette(schedule);

function schedule(): void {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
        scheduled = false;
        __native.redraw();
    });
}

/** A window of rows, when the native side gave a valid one. */
function rowWindow(from?: number, count?: number): RowWindow | undefined {
    return Number.isInteger(from) && Number.isInteger(count) && (from as number) >= 0 && (count as number) >= 0
        ? {from: from as number, count: count as number} : undefined;
}

/**
 * Every call from the native side starts from the list as it is now: the web interface recomputes
 * it before each drawing, the native side may act before drawing.
 */
export const host = {
    start: () => start(p, schedule, schedule),

    /** The palette as plain data, freshly computed; with `from` and `count`, only those rows of the list. */
    view(from?: number, count?: number): string {
        p.refresh();
        return JSON.stringify(viewModel(p, rowWindow(from, count)));
    },

    /** The palette was let go: its search texts go too, so that a closed palette costs only the history. */
    forgetSearches(): void {
        forgetSearches();
        forgetEntries();
    },

    /** Rows `from` to `from + count` of the list as it was last computed, for a list being scrolled. */
    rows(from: number, count: number): string {
        return JSON.stringify(rows(p, rowWindow(from, count) ?? {from: 0, count: 0}).rows);
    },

    /** True when the key was the palette's; false lets the field it was typed in have it. */
    key(press: Press, where: Where): boolean {
        p.refresh();
        return routeKey(p, press, where);
    },

    setQuery(query: string): void {
        p.setQuery(query);
    },

    /** Typing in an overlay's field: the filter of a list, or the text being edited. */
    setOverlayQuery(text: string): void {
        p.v.overlayQuery = text;
        if (p.v.overlay === 'actions' || p.v.overlay === 'boards' || p.v.overlay === 'help') {
            p.v.overlayIndex = 0;
            p.redraw();
        }
    },

    choose(index: number): void {
        p.refresh();
        const rows = p.v.overlay === 'actions' ? actionRows(p) : p.v.overlay === 'boards' ? boardRows(p)
            : p.v.overlay === 'help' ? helpRows(p) : [];
        rows[index]?.run();
    },

    /** The pointer over a row focuses it, unless an overlay covers the list: then it targets the overlay's subject. */
    hover(index: number): void {
        if (p.v.overlay) return;
        p.refresh();
        p.focusAt(index);
    },

    /** A click on a row: ⇧ extends the selection, ⌘ toggles it; otherwise it pastes. */
    click(index: number, shift: boolean, command: boolean): void {
        p.refresh();
        const entry = p.entries[index];
        if (!entry) return;
        if (shift) p.mark(index, 'extend');
        else if (command) p.mark(index, 'toggle');
        else p.paste(entry.item);
    },

    setTab(tab: Tab): void {
        p.setTab(tab);
    },

    setBoard(id: string): void {
        p.store.setActiveBoard(id);
    },

    newBoard(): void {
        p.newBoard();
    },

    addSnippet(text: string): void {
        if (text.trim()) p.store.addSnippet(text);
    },

    openActions(): void {
        p.open('actions');
    },

    closeOverlay(): void {
        p.closeOverlay();
    },

    saveEdit(): void {
        p.saveEdit(p.v.overlayQuery);
    },

    openAccessSettings(): void {
        p.openAccessSettings();
    },

    copyInstead(): void {
        p.copyInstead();
    },

    /** "Paste anyway" on the card that holds back a risky command; "Don't paste" is closeOverlay. */
    pasteAnyway(): void {
        p.pasteAnyway();
    },

    /** The settings, and what the settings sheet says beside them. */
    settings(): string {
        const speed = median(p.v.openTimes);
        return JSON.stringify({
            settings: p.settings,
            speed: speed === null ? p.w('settings.speedUnknown') : p.w('settings.speed', {ms: speed, n: p.v.openTimes.length}),
            ocr: p.w(`ocr.${p.v.ocrEngine}`),
        });
    },

    saveSettings(json: string): void {
        p.saveSettings(normalizeSettings(JSON.parse(json)));
    },

    /** An app picked in the settings: nothing more is kept from it. Its copies already kept stay:
     * forgetting them is ⌘K's, in the palette, where ⌘Z can bring them back. */
    exclude(json: string): void {
        const app: unknown = JSON.parse(json);
        if (isApp(app)) p.saveSettings(excludeApp(p.settings, {name: app.name, bundle: app.bundle}));
    },

    /** An app left out from the settings' list. */
    allow(bundle: string): void {
        p.allow(bundle);
    },

    word(key: string, vars?: Record<string, string | number>): string {
        return p.w(key as Parameters<typeof p.w>[0], vars);
    },
};
