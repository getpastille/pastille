// SPDX-License-Identifier: MIT
// What GJS runs inside GNOME Shell: the palette, in a scope of its own. engine/build.sh wraps
// this bundle in createEngine(sandbox), whose variables (globalThis, window, navigator, timers,
// console, crypto, URL…) stand for the browser's globals, so nothing reaches the shell's own.
import './gjs-url.js';

export {PastilleHost} from './entry.js';
