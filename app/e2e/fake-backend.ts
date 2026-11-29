// SPDX-License-Identifier: MIT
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
    slowOpens: number[];
    opened: Array<{url: string | null, bundle: string | null}>;
    ready: number;
}

const DEFAULT_SETTINGS: Settings = {
    lang: 'en', openShortcut: 'Cmd+Shift+V', keepDays: 0, cleanLinks: true, rejoinPdf: true, tidyAi: true,
    hideSecrets: true, excludedApps: [], openAtLogin: true, pausedUntil: 0,
};

interface Seed {
    state?: Record<string, unknown>;
    settings?: Partial<Settings>;
    trusted?: boolean;
    /** The app in front when pasting. */
    target?: string;
    /** What the fake on-device model answers; absent, the Mac has no Apple Intelligence. */
    title?: string;
    /** How many first title requests the fake model cannot answer now (it answers null). */
    titleFailures?: number;
}

const seed: Seed = (window as unknown as {seed?: Seed}).seed ?? {};

const fake = {
    state: seed.state ? JSON.stringify({items: [], ...seed.state}) : '',
    settings: {...DEFAULT_SETTINGS, ...seed.settings} as Settings,
    trusted: seed.trusted ?? true,
    ocrText: (window as unknown as {seedOcr?: string}).seedOcr ?? '',
    ocrCalls: 0,
    target: seed.target ?? null,
    titles: seed.title ?? null,
    titleCalls: 0,
    titleFailures: seed.titleFailures ?? 0,
    inbox: ((window as unknown as {seedInbox?: Clip[]}).seedInbox ?? []) as Clip[],
    recorded: {pasted: [], copied: [], hidden: 0, tray: [], openedSettings: 0, slowOpens: [], opened: [], ready: 0} as Recorded,
};

function command(cmd: string, args: Record<string, unknown> = {}): unknown {
    switch (cmd) {
    case 'load_state': return fake.state;
    case 'save_state': fake.state = String(args.json); return null;
    case 'load_settings': return fake.settings;
    case 'save_settings': fake.settings = args.settings as Settings; return fake.settings;
    case 'open_shortcut': return fake.settings.openShortcut;
    case 'open_source':
        fake.recorded.opened.push({url: (args.url as string | null) ?? null, bundle: (args.bundle as string | null) ?? null});
        return null;
    case 'accessibility_status': return fake.trusted;
    case 'open_accessibility_settings': fake.recorded.openedSettings += 1; return null;
    case 'paste':
        if (!fake.trusted) throw new Error('accessibility');
        fake.recorded.pasted.push(args.clip as PasteContent);
        return null;
    case 'copy': fake.recorded.copied.push(args.clip as PasteContent); return null;
    case 'hide_window': fake.recorded.hidden += 1; return null;
    case 'tray_state': fake.recorded.tray.push(args); return null;
    case 'report_open': fake.recorded.slowOpens.push(Number(args.ms)); return null;
    case 'ocr': fake.ocrCalls += 1; return fake.ocrText;
    case 'ocr_engine': return 'vision';
    case 'title_engine': return fake.titles !== null;
    case 'title':
        fake.titleCalls += 1;
        return fake.titleCalls <= fake.titleFailures ? null : fake.titles;
    case 'target_app': return fake.target;
    case 'take_clips': return fake.inbox.splice(0);
    case 'ready': fake.recorded.ready += 1; return null;
    default: throw new Error(`fake backend: unknown command ${cmd}`);
    }
}

mockConvertFileSrc('macos');
mockIPC((cmd, args) => command(cmd, args as Record<string, unknown>), {shouldMockEvents: true});

let seq = 0;

/** What the tests drive: events as the Rust side sends them, and what it received. */
const harness = {
    fake,
    copy: (clip: Partial<Clip> & {text?: string}) => {
        fake.inbox.push({kind: 'text', text: '', hash: `h${(seq += 1)}-${clip.text ?? clip.imagePath ?? ''}`, ...clip});
        return emit('clips');
    },
    open: () => emit('opened', {at: Date.now()}),
    ignored: (reason: 'secret' | 'excluded') => emit('ignored', {reason}),
    search: (q: string) => emit('search', {q}),
    setTrusted: (trusted: boolean) => { fake.trusted = trusted; },
};

declare global {
    interface Window { pastille: typeof harness }
}
window.pastille = harness;
