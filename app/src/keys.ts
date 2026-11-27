// SPDX-License-Identifier: GPL-2.0-or-later
// Which command a key press means in the palette. Pure: the caller runs the command.

export type Command =
    | {kind: 'close'} | {kind: 'unmark'} | {kind: 'closeHelp'} | {kind: 'help'}
    | {kind: 'move', step: 1 | -1} | {kind: 'extend', step: 1 | -1}
    | {kind: 'paste'} | {kind: 'pasteNth', index: number}
    | {kind: 'selectAll'} | {kind: 'delete'} | {kind: 'undo'}
    | {kind: 'keep'} | {kind: 'stack'} | {kind: 'pin'} | {kind: 'copy'}
    | {kind: 'tab', step: 1 | -1} | {kind: 'focusSearch'};

export interface Press {
    key: string;
    meta: boolean;
    ctrl: boolean;
    shift: boolean;
}

export interface Context {
    mac: boolean;
    /** The focus is in a field of its own (new board, snippet): only Escape is ours. */
    typingElsewhere: boolean;
    /** The search field is empty, so ⌫ has no character to erase. */
    queryEmpty: boolean;
    /** Some text of the search field is selected, so ⌘C and ⌘A belong to it. */
    queryTextSelected: boolean;
    hasMarks: boolean;
    helpOpen: boolean;
    canUndo: boolean;
}

/** The command for a key press, or null to let the browser handle it (typing in the search). */
export function command(p: Press, c: Context): Command | null {
    const mod = c.mac ? p.meta : p.ctrl;
    const key = p.key.length === 1 ? p.key.toLowerCase() : p.key;
    if (key === 'Escape')
        return c.helpOpen ? {kind: 'closeHelp'} : c.hasMarks ? {kind: 'unmark'} : {kind: 'close'};
    if (c.typingElsewhere)
        return null;
    if (mod && (key === '/' || key === '?'))
        return {kind: 'help'};
    if (c.helpOpen)
        return null;
    return arrows(key, p.shift) ?? withMod(key, mod, p.shift, c) ?? plain(key, mod, p.shift, c);
}

function arrows(key: string, shift: boolean): Command | null {
    if (key !== 'ArrowDown' && key !== 'ArrowUp')
        return null;
    const step = key === 'ArrowDown' ? 1 : -1;
    return shift ? {kind: 'extend', step} : {kind: 'move', step};
}

function withMod(key: string, mod: boolean, shift: boolean, c: Context): Command | null {
    if (!mod || shift)
        return null;
    if (/^[1-9]$/.test(key)) return {kind: 'pasteNth', index: Number(key) - 1};
    switch (key) {
    case 'a': return c.queryTextSelected && !c.hasMarks ? null : {kind: 'selectAll'};
    case 'c': return c.queryTextSelected ? null : {kind: 'copy'};
    case 'z': return c.canUndo ? {kind: 'undo'} : null;
    case 's': return {kind: 'keep'};
    case 'e': return {kind: 'stack'};
    case 't': return {kind: 'pin'};
    case 'f': return {kind: 'focusSearch'};
    case 'Backspace': case 'Delete': return {kind: 'delete'};
    default: return null;
    }
}

function plain(key: string, mod: boolean, shift: boolean, c: Context): Command | null {
    if (mod)
        return null;
    if (key === 'Enter') return {kind: 'paste'};
    if (key === 'Tab') return {kind: 'tab', step: shift ? -1 : 1};
    if (key === 'Delete') return {kind: 'delete'};
    if (key === 'Backspace' && (c.hasMarks || c.queryEmpty)) return {kind: 'delete'};
    return null;
}
