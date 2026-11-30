// SPDX-License-Identifier: MIT
// The tutorials ⌘K « Help » lists: one card per feature, its shortcut first, then what it does and an
// example. Text only: a few hundred bytes each, in the palette's theme and language, nothing to load.

import {normalize} from '@pastille/core/search';

import type {Key, Words} from './i18n';
import {ALT, MOD} from './platform.ts';

export interface Tutorial {
    id: string;
    /** The shortcut that does it, shown first; empty when it has none. */
    keys: string;
    title: Key;
    text: Key;
}

const card = (id: string, keys: string): Tutorial =>
    ({id, keys, title: `tutorial.${id}.title` as Key, text: `tutorial.${id}.text` as Key});

/** In the order someone new to Pastille meets them. */
export const TUTORIALS: readonly Tutorial[] = [
    card('search', ''),
    card('clean', '↵'),
    card('original', `${ALT}↵`),
    card('several', '⇧↓  ↵'),
    card('favourites', `${MOD}T`),
    card('groups', ''),
    card('snippets', ''),
    card('preview', `${MOD}Y  ${MOD}E`),
    card('source', `${MOD}O`),
    card('undo', `${MOD}Z`),
    card('secrets', ''),
    card('pause', ''),
    card('actions', `${MOD}K`),
];

const KEYS = {mod: MOD, alt: ALT};

export function tutorialTitle(t: Tutorial, w: Words): string {
    return w(t.title, KEYS);
}

/** The tutorials whose title contains every typed word, accents and case ignored. */
export function filterTutorials(list: readonly Tutorial[], query: string, w: Words): Tutorial[] {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return list.filter(t => words.every(word => normalize(tutorialTitle(t, w)).includes(word)));
}

/** A tutorial's card, drawn as the preview sheet is: the title, its shortcut beside it, the text. */
export function tutorialCard(t: Tutorial, w: Words): {title: string, keys: string, text: string} {
    return {title: tutorialTitle(t, w), keys: t.keys, text: w(t.text, KEYS)};
}
