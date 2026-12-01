// SPDX-License-Identifier: MIT
// Every action of the palette, with its shortcut, for the ⌘K menu: one list to recognise, nothing to remember.

import {MOD, type Palette} from './controller';
import {ALT, IS_MAC, SHIFT} from './platform';
import {normalize} from '@pastille/core/search';
import {PAUSES} from './settings';

export interface Action {
    id: string;
    label: string;
    keys: string;
    /** Listed only once typed: rare, or destructive. */
    rare?: boolean;
    run: () => void;
}

/** The actions that apply now, to the marked copies or the focused one. */
export function availableActions(p: Palette): Action[] {
    const w = p.w;
    const targets = p.targets();
    const one = targets[0];
    const has = targets.length > 0;
    const history = p.v.tab === 'history';
    const many = targets.length > 1;
    const n = targets.length;
    const savedSearch = typeof p.store.activeBoard.query === 'string';
    const undone = p.store.toUndo;
    const redone = p.store.toRedo;
    // Most used first, destructive last. A rare action stays out of the list until it is typed:
    // ⌘K opens short, and nothing is lost.
    const list: Array<Action | false | undefined> = [
        has && !many && {id: 'paste', label: w('action.paste'), keys: '↵', run: () => p.pasteFocused(false)},
        has && !many && {id: 'original', label: w('action.pasteOriginal'), keys: `${ALT}↵`, run: () => p.pasteFocused(true)},
        many && {id: 'joined', label: w('action.pasteJoined', {n}), keys: '↵', run: () => p.pasteJoined('\n', false, targets)},
        many && {id: 'oneByOne', label: w('action.pasteOneByOne', {n}), keys: `${SHIFT}↵`, run: () => p.pasteOneByOne()},
        many && {id: 'joinedComma', label: w('action.pasteJoinedComma', {n}), keys: '', run: () => p.pasteJoined(', ', false, targets)},
        many && {id: 'joinedSpace', label: w('action.pasteJoinedSpace', {n}), keys: '', rare: true, run: () => p.pasteJoined(' ', false, targets)},
        has && !many && Boolean(one.ocrText) &&
            {id: 'pasteRead', label: w('action.pasteRead'), keys: '', run: () => p.pasteRead(one)},
        has && {id: 'copy', label: w('action.copy'), keys: `${MOD}C`, run: () => p.copy(targets)},
        has && history && targets.some(i => !p.store.isFavourite(i)) &&
            {id: 'pin', label: w('action.pin'), keys: `${MOD}T`, run: () => p.favourite()},
        has && !(p.v.tab === 'boards' && savedSearch) &&
            {id: 'pinGroup', label: w('action.pinGroup'), keys: '', run: () => p.open('boards')},
        has && {id: 'preview', label: w('action.preview'), keys: `${MOD}Y`, run: () => p.open('preview')},
        has && targets.length === 1 && one.kind !== 'image' && one.kind !== 'file' &&
            {id: 'edit', label: w('action.edit'), keys: `${MOD}E`, run: () => p.open('edit')},
        has && !many && Boolean(one.source?.url || one.app?.bundle) &&
            {id: 'openSource', label: w('action.openSource'), keys: `${MOD}O`, run: () => p.openSource(one)},
        has && {id: 'delete', label: w('action.delete'), keys: '⌫', run: () => p.remove(targets)},
        undone !== null && {id: 'undo', label: w('action.undo', {what: p.gestureText(undone)}), keys: `${MOD}Z`, run: () => p.undo()},
        redone !== null && {id: 'redo', label: w('action.redo', {what: p.gestureText(redone)}), keys: IS_MAC ? `${SHIFT}${MOD}Z` : `${MOD}${SHIFT}Z`, run: () => p.redo()},
        history && p.v.query.trim() !== '' &&
            {id: 'saveSearch', label: w('action.saveSearch'), keys: '', run: () => p.saveSearch()},
        p.entries.length > 0 && {id: 'all', label: w('action.selectAll'), keys: `${MOD}A`, run: () => p.selectAll()},
        p.store.state.boards.length > 1 &&
            {id: 'gotoBoard', label: w('action.gotoBoard'), keys: p.v.tab === 'boards' ? '← →' : '', run: () => p.pickBoard()},
        has && history && one.app && !p.settings.excludedApps.some(a => a.bundle === one.app?.bundle) &&
            {id: 'exclude', label: w('action.exclude', {app: one.app.name}), keys: '', run: () => p.exclude(one.app)},
        p.paused && {id: 'resume', label: w('action.resume'), keys: '', run: () => p.resume()},
        ...PAUSES.map(pause => !p.paused &&
            {id: `pause-${pause}`, label: w(`action.pause${pause}`), keys: '', rare: pause !== '1h', run: () => p.pause(pause)}),
        {id: 'settings', label: w('action.settings'), keys: `${MOD},`, run: () => p.open('settings')},
        {id: 'help', label: w('action.help'), keys: '', run: () => p.open('help')},
        has && history && {id: 'forgetDay', label: w('action.forgetDay'), keys: '', rare: true, run: () => p.forgetDay(one)},
        history && p.store.state.items.length > 0 &&
            {id: 'clear', label: w('action.clearHistory'), keys: '', rare: true, run: () => p.store.clearHistory()},
        p.v.tab === 'boards' && p.store.state.boards.length > 1 && {
            id: 'removeBoard', label: w('action.removeBoard', {board: p.boardName(p.store.activeBoard)}),
            keys: '', rare: true, run: () => p.store.removeBoard(p.store.activeBoard.id),
        },
    ];
    return list.filter((a): a is Action => Boolean(a));
}

/** Actions whose label contains every typed word, accents ignored; with nothing typed, the rare ones wait. */
export function filterActions(actions: Action[], query: string): Action[] {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (!words.length) return actions.filter(a => !a.rare);
    return actions.filter(a => words.every(word => normalize(a.label).includes(word)));
}
