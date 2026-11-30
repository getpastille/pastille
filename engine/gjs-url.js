// SPDX-License-Identifier: MIT
// GJS has no URL. In the GNOME Shell bundle `URL` is a variable of the engine's own scope
// (engine/build.sh), never the shell's global: the polyfill goes there.
import {LiteURL} from './url-polyfill.js';

// eslint-disable-next-line no-global-assign
URL = LiteURL;
