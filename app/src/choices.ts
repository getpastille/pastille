// SPDX-License-Identifier: MIT
// The lists the palette's overlays offer: the ⌘K actions, the boards to pin to or go to, the tutorials.
// Pure: drawn by the web interface and by the native macOS palette alike.

import {actionsFor, filterActions, situationOf} from './actions';
import type {Palette} from './controller';
import {TUTORIALS, filterTutorials, tutorialTitle} from './tutorials';

export interface Choice {
    label: string;
    keys: string;
    run: () => void;
}

export function actionRows(p: Palette): Choice[] {
    return filterActions(actionsFor(situationOf(p), p.w), p.v.overlayQuery).map(a => ({
        label: a.label, keys: a.keys, run: () => { p.closeOverlay(); a.run(p); },
    }));
}

export function boardRows(p: Palette): Choice[] {
    const w = p.w;
    const typed = p.v.overlayQuery.trim();
    const needle = typed.toLowerCase();
    if (p.v.boardGoto)
        return p.store.allBoardsByUse().filter(b => p.boardName(b).toLowerCase().includes(needle)).map(b => ({
            label: (typeof b.query === 'string' ? '⌕ ' : '') + p.boardName(b),
            keys: typeof b.query === 'string' ? '' : String(b.items.length),
            run: () => p.goToBoard(b.id),
        }));
    const boards = p.store.boardsByUse().filter(b => p.boardName(b).toLowerCase().includes(needle));
    const rows = boards.map(b => ({
        label: p.boardName(b), keys: String(b.items.length),
        run: () => p.pinTo(b.id),
    }));
    const exact = boards.some(b => p.boardName(b).toLowerCase() === needle);
    if (typed && !exact)
        rows.push({label: w('boards.create', {name: typed}), keys: '', run: () => p.createBoardAndPin(typed)});
    return rows;
}


/** ⌘K « Help »: the tutorials whose title matches what is typed; ↵ opens one. */
export function helpRows(p: Palette): Choice[] {
    return filterTutorials(TUTORIALS, p.v.overlayQuery, p.w).map(t => ({
        label: tutorialTitle(t, p.w), keys: t.keys, run: () => p.openTutorial(t.id),
    }));
}
