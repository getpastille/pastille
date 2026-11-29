// SPDX-License-Identifier: MIT
// The lists the palette's overlays offer: the ⌘K actions, and the boards to pin to or go to.
// Pure: drawn by the web interface and by the native macOS palette alike.

import {availableActions, filterActions} from './actions';
import type {Palette} from './controller';

export interface Choice {
    label: string;
    keys: string;
    run: () => void;
}

export function actionRows(p: Palette): Choice[] {
    return filterActions(availableActions(p), p.v.overlayQuery).map(a => ({
        label: a.label, keys: a.keys, run: () => { p.closeOverlay(); a.run(); },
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

