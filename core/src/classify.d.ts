// SPDX-License-Identifier: MIT
import type {Kind} from './types';

export function classify(input: {text?: string; uris?: string[]; image?: boolean}): Kind;
export function parseUriList(raw: string): string[];
