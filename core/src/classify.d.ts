// SPDX-License-Identifier: GPL-2.0-or-later
import type {Kind} from './types';

export function classify(input: {text?: string; uris?: string[]; image?: boolean}): Kind;
export function parseUriList(raw: string): string[];
