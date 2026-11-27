// SPDX-License-Identifier: GPL-2.0-or-later
import type {Item} from './types';

export interface Recognised {
    swatch?: string;
    domain?: string;
    fileNames?: string[];
    email?: string;
}
export function recognize(item: Pick<Item, 'kind' | 'text' | 'files'>): Recognised;
