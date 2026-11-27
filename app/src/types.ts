// SPDX-License-Identifier: GPL-2.0-or-later
export type {Board, Item, Kind, PasteContent, SourceApp, State} from '@clipdeck/core/model';
import type {SourceApp} from '@clipdeck/core/model';

/** What the Rust side sends on each clipboard change. */
export interface Clip {
    kind: 'text' | 'image' | 'file';
    text: string;
    hash: string;
    imagePath?: string;
    html?: string;
    rtf?: string;
    files?: string[];
    app?: SourceApp;
}

export type Tab = 'history' | 'boards' | 'stack';

/** Settings, kept by the Rust side in settings.json and applied there too. */
export interface Settings {
    lang: 'en' | 'fr';
    openShortcut: string;
    /** 0 keeps everything. */
    keepDays: number;
    cleanLinks: boolean;
    rejoinPdf: boolean;
    hideSecrets: boolean;
    excludedApps: SourceApp[];
    openAtLogin: boolean;
    paused: boolean;
}
