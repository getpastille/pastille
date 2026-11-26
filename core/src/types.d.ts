// SPDX-License-Identifier: GPL-2.0-or-later
export type Kind = 'text' | 'link' | 'code' | 'image' | 'file';

export interface Item {
    id: string;
    kind: Kind;
    text: string;
    hash: string;
    createdAt: number;
    imagePath?: string;
    ocrText?: string;
    uris?: string[];
    starred?: boolean;
}

export interface Board {
    id: string;
    name: string;
    items: Item[];
}

export interface State {
    items: Item[];
    boards: Board[];
    stack: Item[];
}
