// SPDX-License-Identifier: MIT
// The keys of the system the palette runs on: ⌘ and ⌥ on a Mac, Ctrl and Alt elsewhere — the same
// rule as Playwright's ControlOrMeta. Node gives its own platform; without one it is a Mac.

const platform = globalThis.navigator?.platform ?? 'MacIntel';

export const IS_MAC = /^mac/i.test(platform);

/** The primary modifier, as the palette writes it before a key: ⌘K, or Ctrl+K. */
export const MOD = IS_MAC ? '⌘' : 'Ctrl+';
/** The option key, as written before a key: ⌥↵, or Alt+↵. */
export const ALT = IS_MAC ? '⌥' : 'Alt+';
/** The shift key, as written before a key: ⇧↵, or Shift+↵. */
export const SHIFT = IS_MAC ? '⇧' : 'Shift+';

/** Whether the primary modifier is held. */
export const primary = (e: {metaKey: boolean; ctrlKey: boolean}): boolean => IS_MAC ? e.metaKey : e.ctrlKey;
/** Whether the other modifier (⌃ on a Mac, Super elsewhere) is held. */
export const secondary = (e: {metaKey: boolean; ctrlKey: boolean}): boolean => IS_MAC ? e.ctrlKey : e.metaKey;

/** A shortcut as the settings store it ("Cmd+Shift+V"), as this system names its keys. */
export const pretty = (accel: string): string => IS_MAC
    ? accel.replace(/Cmd\+?/, '⌘').replace(/Shift\+?/, '⇧').replace(/Alt\+?/, '⌥').replace(/Ctrl\+?/, '⌃')
    : accel.replace(/Cmd/, 'Super');
