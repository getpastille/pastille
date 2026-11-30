// SPDX-License-Identifier: MIT
import type {Item} from './types';

export function fromAI(item: Pick<Item, 'app' | 'source'>): boolean;
export function stripPleasantries(text: string): string;
export function looksMarkdown(text: string): boolean;
export function markdownToPlain(text: string): string;
export function markdownToHtml(text: string): string;
export function tidyAiAnswer(item: {text: string; html?: string}, target: string | undefined): {text: string; html?: string};
