// SPDX-License-Identifier: MIT
import type {Item} from './types';

export const MAX_TITLE: number;
export function needsTitle(item: Pick<Item, 'kind' | 'text'>): boolean;
export function ruleTitle(item: Pick<Item, 'kind' | 'text'>): string | null;
export function cleanModelTitle(raw: unknown): string;
export function titleFromModel(raw: string | null | undefined): string | undefined;
export function wantsModelTitle(item: Pick<Item, 'kind' | 'text' | 'title'>): boolean;
