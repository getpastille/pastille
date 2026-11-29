// SPDX-License-Identifier: MIT
import type {Item} from './types';

export const TERMINALS: string[];
export const BROWSERS: string[];
export function hiddenChars(text: string): {count: number; message: string | null};
export function stripHidden(text: string): string;
export function riskyCommand(text: string): string[];
export function needsWarning(item: Item, target: string | undefined): string[];
