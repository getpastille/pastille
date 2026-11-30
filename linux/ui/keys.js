// SPDX-License-Identifier: MIT
// A key of the shell, as the palette's code reads it: KeyboardEvent.key and its modifiers, with
// Ctrl as the primary modifier (⌘ on a Mac) and Super as the secondary one (app/src/platform.ts).

import Clutter from 'gi://Clutter';

const NAMES = new Map([
    [Clutter.KEY_Up, 'ArrowUp'], [Clutter.KEY_KP_Up, 'ArrowUp'],
    [Clutter.KEY_Down, 'ArrowDown'], [Clutter.KEY_KP_Down, 'ArrowDown'],
    [Clutter.KEY_Left, 'ArrowLeft'], [Clutter.KEY_KP_Left, 'ArrowLeft'],
    [Clutter.KEY_Right, 'ArrowRight'], [Clutter.KEY_KP_Right, 'ArrowRight'],
    [Clutter.KEY_Return, 'Enter'], [Clutter.KEY_KP_Enter, 'Enter'], [Clutter.KEY_ISO_Enter, 'Enter'],
    [Clutter.KEY_Escape, 'Escape'],
    [Clutter.KEY_Tab, 'Tab'], [Clutter.KEY_ISO_Left_Tab, 'Tab'], [Clutter.KEY_KP_Tab, 'Tab'],
    [Clutter.KEY_BackSpace, 'Backspace'],
    [Clutter.KEY_Delete, 'Delete'], [Clutter.KEY_KP_Delete, 'Delete'],
    [Clutter.KEY_Home, 'Home'], [Clutter.KEY_KP_Home, 'Home'],
    [Clutter.KEY_End, 'End'], [Clutter.KEY_KP_End, 'End'],
    [Clutter.KEY_Page_Up, 'PageUp'], [Clutter.KEY_KP_Page_Up, 'PageUp'],
    [Clutter.KEY_Page_Down, 'PageDown'], [Clutter.KEY_KP_Page_Down, 'PageDown'],
    [Clutter.KEY_space, ' '],
]);

const MODIFIER_KEYS = new Set([Clutter.KEY_Control_L, Clutter.KEY_Control_R, Clutter.KEY_Shift_L, Clutter.KEY_Shift_R,
    Clutter.KEY_Alt_L, Clutter.KEY_Alt_R, Clutter.KEY_Super_L, Clutter.KEY_Super_R, Clutter.KEY_Meta_L,
    Clutter.KEY_Meta_R, Clutter.KEY_ISO_Level3_Shift, Clutter.KEY_Caps_Lock, Clutter.KEY_Num_Lock]);

export const isModifierKey = keyval => MODIFIER_KEYS.has(keyval);

/** The name KeyboardEvent.key gives a key: "ArrowUp", "Enter", "k", "K", "1"… */
export function keyName(keyval) {
    const named = NAMES.get(keyval);
    if (named) return named;
    if (keyval >= Clutter.KEY_F1 && keyval <= Clutter.KEY_F24) return `F${keyval - Clutter.KEY_F1 + 1}`;
    const code = Clutter.keysym_to_unicode(keyval);
    return code ? String.fromCodePoint(code) : '';
}

/** The key's upper-case keysym: "p" and "P" are the same key in a shortcut. */
const upper = keyval => Clutter.keyval_convert_case(keyval)[1];

/** What a key event is for the palette's routing. */
export function pressOf(event) {
    const state = event.get_state();
    return {
        key: keyName(event.get_key_symbol()),
        meta: Boolean(state & Clutter.ModifierType.CONTROL_MASK),
        ctrl: Boolean(state & (Clutter.ModifierType.SUPER_MASK | Clutter.ModifierType.MOD4_MASK)),
        alt: Boolean(state & Clutter.ModifierType.MOD1_MASK),
        shift: Boolean(state & Clutter.ModifierType.SHIFT_MASK),
        repeat: Boolean(event.get_flags() & Clutter.EventFlags.FLAG_REPEATED),
    };
}

/**
 * A shortcut typed to open Pastille, as its settings write it ("Ctrl+Shift+V"); null while only
 * modifiers are held, or for a key a shortcut cannot hold.
 */
export function shortcutOf(event) {
    const keyval = event.get_key_symbol();
    if (isModifierKey(keyval)) return null;
    const state = event.get_state();
    const mods = [];
    if (state & Clutter.ModifierType.CONTROL_MASK) mods.push('Ctrl');
    if (state & Clutter.ModifierType.MOD1_MASK) mods.push('Alt');
    if (state & Clutter.ModifierType.SHIFT_MASK) mods.push('Shift');
    if (state & (Clutter.ModifierType.SUPER_MASK | Clutter.ModifierType.MOD4_MASK)) mods.push('Super');
    let key;
    if (keyval === Clutter.KEY_space) key = 'Space';
    else if (keyval >= Clutter.KEY_F1 && keyval <= Clutter.KEY_F24) key = `F${keyval - Clutter.KEY_F1 + 1}`;
    else {
        const code = Clutter.keysym_to_unicode(upper(keyval));
        key = code ? String.fromCodePoint(code) : '';
        if (!/^[A-Z0-9]$/.test(key)) return null;
    }
    return [...mods, key].join('+');
}
