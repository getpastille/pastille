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
    /** The app in front when the copy was made. */
    app?: SourceApp;
    html?: string;
    rtf?: string;
    /** Absolute paths of files copied in the Finder. */
    files?: string[];
    /** Read from a screen area by Pastille; `imagePath` keeps the area. */
    capture?: boolean;
}

export interface SourceApp {
    name: string;
    bundle: string;
}

/** What is written to the clipboard for a paste or a copy. */
export interface PasteContent {
    text: string;
    html?: string;
    rtf?: string;
    files?: string[];
    imagePath?: string;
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
