// SPDX-License-Identifier: MIT
// The palette's logic without a screen, for the native macOS app, which runs it through
// JavaScriptCore and draws the result with AppKit. Everything goes in and out as plain JSON values,
// so that the same core (history, search, privacy, paste tidying) serves every front-end.

import * as M from '@clipdeck/core/model';
import {classify} from '@clipdeck/core/classify';
import {recognize} from '@clipdeck/core/recognize';
import {prune} from '@clipdeck/core/retention';
import {prepareForPaste} from '@clipdeck/core/tidy';

import {flatten, historySections, itemsOf} from './entries.ts';
import {words, type Key} from './i18n.ts';
import {rowDetail, rowTitle, sectionTitle} from './rowtext.ts';
import {normalizeSettings} from './settings.ts';
import type {Clip, Item, PasteContent, Settings, State} from './types';

const HISTORY_SIZE = 500;

/** One line of the list: a section heading, or a copy. */
export type Row =
    | {type: 'section', title: string}
    | {type: 'item', id: string, title: string, detail: string, kind: string, mono: boolean,
        imagePath?: string, swatch?: string, number?: number};

export interface Engine {
    load(stateJson: string, settings: unknown): void;
    settings(): Settings;
    setSettings(settings: unknown): Settings;
    word(key: string, vars?: Record<string, string | number>): string;
    /** Adds a copy; returns the id of an image to read, or null. */
    addClip(clip: Clip, id: string): string | null;
    setOcr(id: string, text: string): void;
    /** Images never read, oldest first. */
    unread(): Array<{id: string, imagePath: string}>;
    rows(query: string, now: number): Row[];
    /** What to put on the clipboard for a copy, which then counts one more use. */
    paste(id: string, original: boolean, now: number): PasteContent | null;
    remove(id: string): void;
    toggleKeep(id: string): void;
    /** Applies the retention rules; true when something was forgotten. */
    prune(now: number): boolean;
    stateJson(): string;
    images(): string[];
}

export function createEngine(): Engine {
    let state: State = M.emptyState();
    let settings: Settings = normalizeSettings({});
    const w = (key: string, vars?: Record<string, string | number>) => words(settings.lang)(key as Key, vars);
    const find = (id: string): Item | undefined => state.items.find(i => i.id === id);

    function itemRow(item: Item, index: number, now: number): Row {
        const seen = recognize(item);
        return {
            type: 'item', id: item.id, kind: item.kind, mono: item.kind === 'code',
            title: rowTitle(item, settings, w), detail: rowDetail(item, settings, w, now),
            ...(item.imagePath ? {imagePath: item.imagePath} : {}),
            ...(seen.swatch ? {swatch: seen.swatch} : {}),
            ...(index < 9 ? {number: index + 1} : {}),
        };
    }

    return {
        load(stateJson, raw) {
            state = M.loadState(stateJson);
            settings = normalizeSettings(raw);
        },
        settings: () => settings,
        setSettings(raw) {
            settings = normalizeSettings(raw);
            return settings;
        },
        word: (key, vars) => w(key, vars),
        addClip(clip, id) {
            const kind = clip.kind === 'text' ? classify({text: clip.text}) : clip.kind;
            const {copiedAt, ...rest} = clip;
            const known = state.items.some(i => i.hash === clip.hash);
            state = M.addItem(state, {...rest, kind, id, createdAt: copiedAt ?? Date.now()}, HISTORY_SIZE);
            const added = state.items[0];
            return added.kind === 'image' && added.imagePath && !known ? added.id : null;
        },
        setOcr(id, text) {
            state = M.setOcr(state, id, text);
        },
        unread: () => state.items
            .filter(i => i.kind === 'image' && i.imagePath && i.ocrText === undefined)
            .map(i => ({id: i.id, imagePath: i.imagePath as string}))
            .reverse(),
        rows(query, now) {
            const sections = historySections(state.items, {text: query, unfolded: new Set(), now});
            const rows: Row[] = [];
            let index = 0;
            for (const section of sections) {
                const title = sectionTitle(section, w);
                if (title) rows.push({type: 'section', title});
                for (const item of flatten([section]).flatMap(itemsOf))
                    rows.push(itemRow(item, index++, now));
            }
            return rows;
        },
        paste(id, original, now) {
            const item = find(id);
            if (!item) return null;
            const clip = prepareForPaste(item, {original, cleanLinks: settings.cleanLinks, rejoinPdf: settings.rejoinPdf});
            state = M.recordPaste(state, id, now, {forgetOneTime: settings.hideSecrets});
            return clip;
        },
        remove(id) {
            state = M.removeItem(state, id);
        },
        toggleKeep(id) {
            state = M.toggleStar(state, id);
        },
        prune(now) {
            const next = prune(state, {now, keepDays: settings.keepDays, hideSecrets: settings.hideSecrets});
            const changed = next !== state;
            state = next;
            return changed;
        },
        stateJson: () => JSON.stringify(state),
        images: () => [...M.referencedImages(state)] as string[],
    };
}
