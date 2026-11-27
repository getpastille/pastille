// SPDX-License-Identifier: GPL-2.0-or-later
import type {Board, Item, Kind, PasteContent, SourceApp, State} from './types';

export type {Board, Item, Kind, PasteContent, SourceApp, State};
export const KINDS: Kind[];
export const DEFAULT_BOARD_ID: string;
export function emptyState(): State;
export function addItem(state: State, item: Item, maxSize: number): State;
export function removeItem(state: State, id: string): State;
export function removeItems(state: State, ids: string[]): State;
export function setStarred(state: State, ids: string[], starred: boolean): State;
export function editItem(state: State, id: string, text: string, hash: string): State;
export function clearHistory(state: State): State;
export function toggleStar(state: State, id: string): State;
export function setOcr(state: State, id: string, ocrText: string): State;
export function addBoard(state: State, id: string, name: string): State;
export function removeBoard(state: State, id: string): State;
export function pinToBoard(state: State, boardId: string, item: Item, newId: string): State;
export function unpinFromBoard(state: State, boardId: string, itemId: string): State;
export function unpinItems(state: State, boardId: string, itemIds: string[]): State;
export function pushStack(state: State, item: Item, newId: string): State;
export function removeFromStack(state: State, id: string): State;
export function removeStackItems(state: State, ids: string[]): State;
export function clearStack(state: State): State;
export function popStack(state: State): [Item | null, State];
export function referencedImages(state: State): Set<string>;
export function exportBoard(board: Board): {format: 'clipdeck-board'; version: 1; name: string; items: Omit<Item, 'id' | 'imagePath'>[]};
export function importBoard(state: State, data: unknown, newId: () => string): State;
export function loadState(json: string): State;
