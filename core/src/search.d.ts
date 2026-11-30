// SPDX-License-Identifier: MIT
import type {Item} from './types';

export function normalize(s: string): string;
export function editDistance(a: string, b: string): number;
export function search<T extends Pick<Item, 'kind'> & Partial<Item>>(items: T[], query: string, kind?: string): T[];
export function dayKey(ts: number, now?: number): 'today' | 'yesterday' | 'older';
export function dayBucket(ts: number, now?: number): 'Aujourd’hui' | 'Hier' | 'Plus ancien';
export function rankByUse<T extends {createdAt: number; uses?: number; usedAt?: number}>(items: T[], now?: number): T[];
export function forgetSearchTexts(): void;
export function prepareSearch<T extends Pick<Item, 'kind'> & Partial<Item>>(items: T[]): (budgetMs?: number) => boolean;
