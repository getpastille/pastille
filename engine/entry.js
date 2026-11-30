// SPDX-License-Identifier: MIT
// The palette without a screen (app/src/host.ts), as each native app calls it: PastilleHost.
// Events of the native side come in through `emit`, as JSON.

import {host} from '../app/src/host.ts';
import {dispatch} from '../app/src/native.ts';

export const PastilleHost = {...host, emit: (name, json) => dispatch(name, json ? JSON.parse(json) : null)};
