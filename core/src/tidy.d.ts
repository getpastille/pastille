// SPDX-License-Identifier: MIT
import type {Item, PasteContent} from './types';

export const PDF_READERS: string[];
export function cleanUrl(text: string): string;
export function rejoinLines(text: string): string;
export function prepareForPaste(item: Item, options?: {original?: boolean; cleanLinks?: boolean; rejoinPdf?: boolean}): PasteContent;
export function joinForPaste(items: Item[], separator: string, options?: {cleanLinks?: boolean; rejoinPdf?: boolean}): PasteContent;
