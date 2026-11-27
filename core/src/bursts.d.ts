// SPDX-License-Identifier: MIT
import type {Item, SourceApp} from './types';

export type Entry<T> = {type: 'item'; item: T} | {type: 'group'; id: string; app: SourceApp | undefined; items: T[]};
export function groupBursts<T extends Pick<Item, 'id' | 'createdAt' | 'app'>>(items: T[], options?: {minSize?: number; gapMs?: number}): Array<Entry<T>>;
