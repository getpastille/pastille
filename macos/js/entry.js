// SPDX-License-Identifier: MIT
// What JavaScriptCore runs: the browser's missing pieces, then the palette without a screen.
// PastilleHost is what Swift calls.
import './shims.js';
import './url-polyfill.js';

import {host} from '../../app/src/host.ts';
import {dispatch} from './tauri-event.js';

export const PastilleHost = {...host, emit: (name, json) => dispatch(name, json ? JSON.parse(json) : null)};
