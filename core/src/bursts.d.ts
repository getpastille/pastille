// SPDX-License-Identifier: GPL-2.0-or-later
import type {Item, SourceApp} from './types';

export type Entry<T> = {type: 'item'; item: T} | {type: 'group'; id: string; app: SourceApp | undefined; items: T[]};
export function groupBursts<T extends Pick<Item, 'id' | 'createdAt' | 'app'>>(items: T[], options?: {minSize?: number; gapMs?: number}): Array<Entry<T>>;
