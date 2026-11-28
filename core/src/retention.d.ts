// SPDX-License-Identifier: MIT
import type {State} from './types';

export const SECRET_TTL_MS: number;
export const ONE_TIME_TTL_MS: number;
export function prune<S extends Pick<State, 'items'>>(state: S, rules: {now: number; keepDays: number; hideSecrets: boolean}): S;
