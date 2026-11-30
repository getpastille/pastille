// SPDX-License-Identifier: MIT
// What JavaScriptCore runs in the macOS app: the browser's missing pieces, then the palette.
// The bundle sets globalThis.PastilleBundle; Swift calls PastilleBundle.PastilleHost.
import './jsc-shims.js';
import './url-polyfill.js';

export {PastilleHost} from './entry.js';
