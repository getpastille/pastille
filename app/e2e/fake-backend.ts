// SPDX-License-Identifier: GPL-2.0-or-later
// Stands in for the Rust side in end-to-end tests: same commands and events, in memory.

import {mockConvertFileSrc, mockIPC} from '@tauri-apps/api/mocks';
import {emit} from '@tauri-apps/api/event';

import type {Clip, PasteContent, Settings} from '../src/types';

interface Recorded {
    pasted: PasteContent[];
    copied: PasteContent[];
    hidden: number;
    tray: Array<Record<string, unknown>>;
    openedSettings: number;
    openedScreenSettings: number;
    slowOpens: number[];
}

const DEFAULT_SETTINGS: Settings = {
    lang: 'en', openShortcut: 'Cmd+P', captureShortcut: 'Cmd+Shift+2', keepDays: 0, cleanLinks: true, rejoinPdf: true,
    hideSecrets: true, excludedApps: [], openAtLogin: true, paused: false,
};

interface Seed {
    state?: Record<string, unknown>;
    settings?: Partial<Settings>;
    trusted?: boolean;
    captureTaken?: boolean;
}

const seed: Seed = (window as unknown as {seed?: Seed}).seed ?? {};

const fake = {
    state: seed.state ? JSON.stringify({items: [], stack: [], ...seed.state}) : '',
    settings: {...DEFAULT_SETTINGS, ...seed.settings} as Settings,
    trusted: seed.trusted ?? true,
    captureTaken: seed.captureTaken ?? false,
    recorded: {pasted: [], copied: [], hidden: 0, tray: [], openedSettings: 0, openedScreenSettings: 0, slowOpens: []} as Recorded,
};

function command(cmd: string, args: Record<string, unknown> = {}): unknown {
    switch (cmd) {
    case 'load_state': return fake.state;
    case 'save_state': fake.state = String(args.json); return null;
    case 'load_settings': return fake.settings;
    case 'save_settings': fake.settings = args.settings as Settings; return fake.settings;
    case 'shortcuts': return [fake.settings.openShortcut, 'CommandOrControl+Shift+B'];
    case 'accessibility_status': return fake.trusted;
    case 'open_accessibility_settings': fake.recorded.openedSettings += 1; return null;
    case 'paste':
        if (!fake.trusted) throw new Error('accessibility');
        fake.recorded.pasted.push(args.clip as PasteContent);
        return null;
    case 'copy': fake.recorded.copied.push(args.clip as PasteContent); return null;
    case 'hide_window': fake.recorded.hidden += 1; return null;
    case 'tray_state': fake.recorded.tray.push(args); return null;
    case 'tray_labels': return null;
    case 'report_open': fake.recorded.slowOpens.push(Number(args.ms)); return null;
    case 'ocr': return '';
    case 'capture_taken': return fake.captureTaken;
    case 'open_screen_recording_settings': fake.recorded.openedScreenSettings += 1; return null;
    default: throw new Error(`fake backend: unknown command ${cmd}`);
    }
}

mockConvertFileSrc('macos');
mockIPC((cmd, args) => command(cmd, args as Record<string, unknown>), {shouldMockEvents: true});

let seq = 0;

/** What the tests drive: events as the Rust side sends them, and what it received. */
const harness = {
    fake,
    copy: (clip: Partial<Clip> & {text?: string}) => emit('clip', {
        kind: 'text', text: '', hash: `h${(seq += 1)}-${clip.text ?? clip.imagePath ?? ''}`, ...clip,
    } satisfies Clip),
    open: () => emit('opened', {at: Date.now()}),
    ignored: (reason: 'secret' | 'excluded') => emit('ignored', {reason}),
    search: (q: string) => emit('search', {q}),
    setTrusted: (trusted: boolean) => { fake.trusted = trusted; },
    needsScreenRecording: () => emit('needs-screen-recording', {}),
};

declare global {
    interface Window { pastille: typeof harness }
}
window.pastille = harness;
