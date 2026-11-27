// SPDX-License-Identifier: GPL-2.0-or-later
import type {Item, PasteContent} from './types';

export const PDF_READERS: string[];
export function cleanUrl(text: string): string;
export function rejoinLines(text: string): string;
export function prepareForPaste(item: Item, options?: {original?: boolean; cleanLinks?: boolean; rejoinPdf?: boolean; asImage?: boolean; asText?: boolean}): PasteContent;
