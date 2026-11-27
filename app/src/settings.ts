// SPDX-License-Identifier: GPL-2.0-or-later
// Settings: defaults, the choices offered, and a check of what comes back from disk.

import {isLang} from './i18n.ts';
import type {Settings, SourceApp} from './types';

export const OPEN_SHORTCUTS = ['Cmd+P', 'Cmd+Shift+V', 'Cmd+Alt+V', 'Cmd+Ctrl+V'] as const;
/** Kept in step with CAPTURE_SHORTCUTS in settings.rs: never ⌘C nor a macOS capture. */
export const CAPTURE_SHORTCUTS = ['Cmd+Shift+2', 'Cmd+Shift+1', 'Cmd+Alt+2', 'Cmd+Ctrl+2'] as const;
export const KEEP_DAYS = [0, 1, 7, 30, 90] as const;

export const DEFAULT_SETTINGS: Settings = {
    lang: 'en', openShortcut: 'Cmd+P', captureShortcut: 'Cmd+Shift+2', keepDays: 0, cleanLinks: true, rejoinPdf: true,
    hideSecrets: true, excludedApps: [], openAtLogin: true, paused: false,
};

const isApp = (a: unknown): a is SourceApp =>
    typeof a === 'object' && a !== null &&
    typeof (a as SourceApp).bundle === 'string' && typeof (a as SourceApp).name === 'string';

/** Keeps each field that is valid and falls back to the default for the others. */
export function normalizeSettings(raw: unknown): Settings {
    const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
    const bool = (key: keyof Settings) => typeof r[key] === 'boolean' ? r[key] as boolean : DEFAULT_SETTINGS[key] as boolean;
    return {
        lang: isLang(r.lang) ? r.lang : DEFAULT_SETTINGS.lang,
        openShortcut: typeof r.openShortcut === 'string' && r.openShortcut ? r.openShortcut : DEFAULT_SETTINGS.openShortcut,
        captureShortcut: (CAPTURE_SHORTCUTS as readonly unknown[]).includes(r.captureShortcut)
            ? r.captureShortcut as string : DEFAULT_SETTINGS.captureShortcut,
        keepDays: (KEEP_DAYS as readonly number[]).includes(r.keepDays as number) ? r.keepDays as number : DEFAULT_SETTINGS.keepDays,
        cleanLinks: bool('cleanLinks'),
        rejoinPdf: bool('rejoinPdf'),
        hideSecrets: bool('hideSecrets'),
        excludedApps: Array.isArray(r.excludedApps) ? r.excludedApps.filter(isApp) : [],
        openAtLogin: bool('openAtLogin'),
        paused: bool('paused'),
    };
}

export function excludeApp(settings: Settings, app: SourceApp): Settings {
    if (settings.excludedApps.some(a => a.bundle === app.bundle))
        return settings;
    return {...settings, excludedApps: [...settings.excludedApps, app]};
}

export function allowApp(settings: Settings, bundle: string): Settings {
    return {...settings, excludedApps: settings.excludedApps.filter(a => a.bundle !== bundle)};
}

/** Median of the recorded opening times, in whole milliseconds. */
export function median(values: readonly number[]): number | null {
    if (!values.length)
        return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}
