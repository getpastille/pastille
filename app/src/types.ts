// SPDX-License-Identifier: GPL-2.0-or-later
export type {Board, Item, Kind, State} from '@clipdeck/core/model';

/** Ce que le Rust envoie à chaque changement du presse-papier. */
export interface Clip {
    kind: 'text' | 'image';
    text: string;
    hash: string;
    imagePath?: string;
}

export type Tab = 'history' | 'boards' | 'stack';
