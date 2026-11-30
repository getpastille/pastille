// SPDX-License-Identifier: MIT
// The shortcut that opens Pastille, as one types it: "Ctrl+P", "Cmd+Shift+V", "Super+Alt+F5".
// The same form is checked on the Rust side, which hands it to macOS or to GNOME.

/** Modifiers in the order they are written. Cmd is ⌘ on a Mac; Super is the Windows key elsewhere. */
const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Cmd', 'Super'] as const;
const KEY = /^([A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|Space)$/;

/** A shortcut that can open Pastille: modifiers once each, at least one besides Shift, then one key. */
export function isShortcut(accel: string): boolean {
    const parts = accel.split('+');
    const key = parts.pop() ?? '';
    const mods = new Set(parts);
    return KEY.test(key) && mods.size === parts.length
        && parts.every(m => (MODIFIERS as readonly string[]).includes(m))
        && parts.some(m => m !== 'Shift')
        && !(mods.has('Cmd') && mods.has('Super'));
}

interface KeyPress {key: string; code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean}

/** The key itself: a letter as typed (the keyboard's layout), a digit or a function key by its place. */
function keyName(e: KeyPress): string | null {
    if (/^[a-z]$/i.test(e.key)) return e.key.toUpperCase();
    const digit = /^Digit([0-9])$/.exec(e.code);
    if (digit) return digit[1];
    if (/^F([1-9]|1[0-9]|2[0-4])$/.test(e.key)) return e.key;
    if (e.code === 'Space') return 'Space';
    return null;
}

/** The shortcut a key press makes, or null while it is only modifiers or not a shortcut at all. */
export function shortcutOf(e: KeyPress, mac: boolean): string | null {
    const key = keyName(e);
    if (!key) return null;
    const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && (mac ? 'Cmd' : 'Super')]
        .filter((m): m is string => Boolean(m));
    const accel = [...mods, key].join('+');
    return isShortcut(accel) ? accel : null;
}
