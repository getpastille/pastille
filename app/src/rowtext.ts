// SPDX-License-Identifier: MIT
// The words of a row: its title, its detail line, the heading of its section. Pure, shared by the
// web interface and the native macOS palette (which runs it through JavaScriptCore).

import {needsTitle, ruleTitle} from '@pastille/core/autotitle';
import {recognize} from '@pastille/core/recognize';
import {looksOneTime, looksSecret, maskSecret} from '@pastille/core/secrets';
import {hiddenChars} from '@pastille/core/shield';

import type {Section} from './entries';
import {plural, type Words} from './i18n.ts';
import {imageTitle} from './titles.ts';
import type {Item} from './types';

/** What the words of a row depend on in the settings. */
export interface RowSettings {
    hideSecrets: boolean;
}

export function ago(ts: number, w: Words, now = Date.now()): string {
    const s = Math.max(0, Math.round((now - ts) / 1000));
    if (s < 60) return w('ago.now');
    if (s < 3600) return w('ago.min', {n: Math.floor(s / 60)});
    if (s < 86400) return w('ago.hour', {n: Math.floor(s / 3600)});
    return w('ago.day', {n: Math.floor(s / 86400)});
}

/** A secret shown masked in the list. */
export function isHidden(item: Item, s: RowSettings): boolean {
    return s.hideSecrets && looksSecret(item.text);
}

/** What a copy reads as, worked out once: a copy never changes, an edit makes a new object. */
const readings = new WeakMap<Item, {title: string | null, hidden: number}>();

function reading(item: Item): {title: string | null, hidden: number} {
    let found = readings.get(item);
    if (!found) {
        found = {title: needsTitle(item) ? ruleTitle(item) : null, hidden: hiddenChars(item.text).count};
        readings.set(item, found);
    }
    return found;
}

/** A long copy's name: the one the rules find, else the one the on-device model wrote. */
export function longTitle(item: Item): string | null {
    if (!needsTitle(item)) return null;
    return reading(item).title ?? (item.title || null);
}

export function rowTitle(item: Item, s: RowSettings, w: Words): string {
    if (isHidden(item, s)) return maskSecret(item.text);
    if (item.kind === 'image') return imageTitle(item.ocrText) ?? w('kind.image');
    if (item.kind === 'file') return recognize(item).fileNames?.join(', ') || item.text;
    return longTitle(item) ?? item.text.replace(/\s+/g, ' ').trim().slice(0, 240);
}

export function rowDetail(item: Item, s: RowSettings, w: Words, now = Date.now()): string {
    const seen = recognize(item);
    const parts = [item.app?.name, item.source?.title, ago(item.createdAt, w, now), seen.domain, seen.email,
        item.copies && item.copies > 1 ? w('detail.copies', {n: item.copies}) : '',
        s.hideSecrets && looksOneTime(item.text) && !item.starred ? w('detail.oneTime') : '',
        seen.fileNames && seen.fileNames.length > 1 ? plural(w, 'detail.files', seen.fileNames.length) : '',
        item.ocrText ? w('detail.ocr') : '', item.starred ? w('detail.kept') : '',
        isHidden(item, s) ? w('detail.secret') : '',
        reading(item).hidden ? plural(w, 'detail.hidden', reading(item).hidden) : ''];
    return parts.filter(Boolean).join(' · ');
}

export function sectionTitle(section: Section, w: Words): string {
    if (section.key === 'kept') return w('section.kept');
    if (section.key === 'results') return plural(w, 'results', section.count);
    if (section.key === 'plain') return '';
    return w(`day.${section.key}`);
}
