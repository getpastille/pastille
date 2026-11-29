// SPDX-License-Identifier: MIT
import type {Item, PasteContent} from './types';

export const PDF_READERS: string[];
export function cleanUrl(text: string): string;
export function rejoinLines(text: string): string;
export interface PasteOptions {original?: boolean; cleanLinks?: boolean; rejoinPdf?: boolean; tidyAi?: boolean; target?: string}
export function prepareForPaste(item: Item, options?: PasteOptions): PasteContent;
export function joinForPaste(items: Item[], separator: string, options?: Omit<PasteOptions, 'original'>): PasteContent;
