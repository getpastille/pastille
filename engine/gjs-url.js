// SPDX-License-Identifier: MIT
// GJS has no URL. In the GNOME Shell bundle `URL` is a variable of the engine's own scope
// (engine/build.sh), never the shell's global: the polyfill goes there.
import {LiteURL} from './url-polyfill.js';

// biome-ignore lint/suspicious/noGlobalAssign: GJS has no URL; the palette's code expects the global one.
URL = LiteURL;
