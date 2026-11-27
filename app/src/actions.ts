// SPDX-License-Identifier: GPL-2.0-or-later
// Every action of the palette, with its shortcut, for the ⌘K menu: one list to recognise, nothing to remember.

import {MOD, type Palette} from './controller';
import {normalize} from '@clipdeck/core/search';

export interface Action {
    id: string;
    label: string;
    keys: string;
    run: () => void;
}

/** The actions that apply now, to the marked copies or the focused one. */
export function availableActions(p: Palette): Action[] {
    const w = p.w;
    const targets = p.targets();
    const one = targets[0];
    const has = targets.length > 0;
    const history = p.v.tab === 'history';
    const list: Array<Action | false | undefined> = [
        has && {id: 'paste', label: w('action.paste'), keys: '↵', run: () => p.pasteFocused(false)},
        has && {id: 'original', label: w('action.pasteOriginal'), keys: '⌥↵', run: () => p.pasteFocused(true)},
        has && targets.length === 1 && Boolean(one.capture && one.imagePath) &&
            {id: 'pasteImage', label: w('action.pasteImage'), keys: '', run: () => p.pasteFocused(false, 'image')},
        has && targets.length === 1 && one.kind === 'image' && Boolean(one.ocrText) &&
            {id: 'pasteText', label: w('action.pasteText'), keys: '', run: () => p.pasteFocused(false, 'text')},
        has && p.v.tab !== 'stack' && {id: 'stack', label: w('action.stack'), keys: '⇧↵', run: () => p.stack(targets)},
        has && {id: 'preview', label: w('action.preview'), keys: `${MOD}Y`, run: () => p.open('preview')},
        has && targets.length === 1 && one.kind !== 'image' && one.kind !== 'file' &&
            {id: 'edit', label: w('action.edit'), keys: `${MOD}E`, run: () => p.open('edit')},
        has && {id: 'pin', label: w('action.pin'), keys: `${MOD}T`, run: () => p.open('boards')},
        has && history && {
            id: 'keep', label: targets.every(i => i.starred) ? w('action.unkeep') : w('action.keep'),
            keys: `${MOD}S`, run: () => p.keep(targets),
        },
        has && {id: 'copy', label: w('action.copy'), keys: `${MOD}C`, run: () => p.copy(targets)},
        has && {id: 'delete', label: w('action.delete'), keys: '⌫', run: () => p.remove(targets)},
        has && history && one.app && !p.settings.excludedApps.some(a => a.bundle === one.app?.bundle) &&
            {id: 'exclude', label: w('action.exclude', {app: one.app.name}), keys: '', run: () => p.exclude(one.app)},
        p.store.canUndo && {id: 'undo', label: w('action.undo'), keys: `${MOD}Z`, run: () => p.undo()},
        p.entries.length > 0 && {id: 'all', label: w('action.selectAll'), keys: `${MOD}A`, run: () => p.selectAll()},
        history && p.store.state.items.length > 0 &&
            {id: 'clear', label: w('action.clearHistory'), keys: '', run: () => p.store.clearHistory()},
        p.v.tab === 'stack' && p.store.state.stack.length > 0 &&
            {id: 'clearStack', label: w('action.clearStack'), keys: '', run: () => p.store.clearStack()},
        p.v.tab === 'boards' && p.store.state.boards.length > 1 && {
            id: 'removeBoard', label: w('action.removeBoard', {board: p.boardName(p.store.activeBoard)}),
            keys: '', run: () => p.store.removeBoard(p.store.activeBoard.id),
        },
        {id: 'pause', label: p.settings.paused ? w('action.resume') : w('action.pause'), keys: '', run: () => p.togglePause()},
        {id: 'settings', label: w('action.settings'), keys: `${MOD},`, run: () => p.open('settings')},
    ];
    return list.filter((a): a is Action => Boolean(a));
}

/** Actions whose label contains every typed word, accents ignored. */
export function filterActions(actions: Action[], query: string): Action[] {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return actions.filter(a => words.every(word => normalize(a.label).includes(word)));
}
