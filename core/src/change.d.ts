// SPDX-License-Identifier: MIT
import type {State} from './types';

/** `current` with the change from `from` to `to` applied; what changed since stays. */
export function applyChange(current: State, from: State, to: State): State;
