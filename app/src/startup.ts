// SPDX-License-Identifier: MIT
// How the palette starts and what it listens to, for every interface that draws it: the settings,
// the history, the copies that waited, and the events of the native side.

import {invoke, listen} from './native';

import type {OcrEngine, Palette} from './controller';
import type {Clip} from './types';

const RETENTION_EVERY_MS = 5 * 60_000;

/** The copies the native side kept since the last time, oldest first. */
async function takeClips(p: Palette): Promise<void> {
    const clips = await invoke<Clip[]>('take_clips');
    for (const clip of clips)
        p.store.addClip(clip);
    // A copy of the person's own ends the copies pasted one by one: ⌘V is theirs again.
    if (clips.length) p.queue.copied();
}

/**
 * Loads everything and listens; `draw` draws at once, `schedule` coalesces changes. `loaded` runs
 * when the history is there, before the first drawing (the web interface adds its keyboard then).
 */
export async function start(p: Palette, draw: () => void, schedule: () => void, loaded: () => void = () => {}): Promise<void> {
    await p.loadSettings();
    p.v.shortcut = await invoke<string>('open_shortcut');
    p.v.ocrEngine = await invoke<OcrEngine>('ocr_engine');
    p.store.ocrOn = p.v.ocrEngine !== 'none';
    // Apple Intelligence names long copies when the Mac has it; without it, nothing changes.
    p.store.titlesOn = await invoke<boolean>('title_engine').catch(() => false);
    p.store.onChange(schedule);
    await p.store.load();
    await takeClips(p);
    p.applyRetention();
    setInterval(() => p.applyRetention(), RETENTION_EVERY_MS);
    loaded();
    await listen('clips', () => takeClips(p).catch(e => console.error('pastille: copies not taken', e)));
    await listen<{at: number}>('opened', e => p.opened(e.payload?.at ?? Date.now()));
    await listen<{reason: 'secret' | 'excluded'}>('ignored', e => p.countIgnored(e.payload.reason));
    await listen<{q: string}>('search', e => p.showSearch(e.payload.q));
    await listen('open-settings', () => p.open('settings'));
    // The paste key, pressed in any app while copies wait to be pasted one by one.
    await listen('paste-key', () => p.queue.next().catch(e => console.error('pastille: next copy not pasted', e)));
    // The menu's pause is done on the native side, which may run it before the interface loads.
    await listen('settings-changed', async () => {
        await p.loadSettings();
        draw();
    });
    await listen('shortcuts-changed', async () => {
        p.v.shortcut = await invoke<string>('open_shortcut');
        draw();
    });
    draw();
    // Drawn: the native side may show the palette now, if an opening waited for it.
    await invoke('ready');
    // Two engines, two queues: the titles do not wait for every image to be read.
    for (const backlog of [p.store.readUnreadImages(), p.store.nameUntitled()])
        backlog.catch(e => console.error('pastille: backlog', e));
}
