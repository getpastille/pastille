// SPDX-License-Identifier: MIT
import type {Item} from './types';

export interface Recognised {
    swatch?: string;
    domain?: string;
    fileNames?: string[];
    email?: string;
}
export function recognize(item: Pick<Item, 'kind' | 'text' | 'files'>): Recognised;
