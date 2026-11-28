// SPDX-License-Identifier: MIT
// Entry point: events from the Rust side, the keyboard, and drawing.

import {invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';

import {Palette, MAC, type OcrEngine} from './controller';
import {words} from './i18n';
import {command, type Overlay} from './keys';
import {actionRows, boardRows} from './overlays';
import {installPeek} from './peek';
import {render} from './view';
import type {Clip} from './types';

const RETENTION_EVERY_MS = 5 * 60_000;

const root = document.getElementById('panel') as HTMLElement;
const p = new Palette(() => draw());
let drawnOverlay: Overlay | null = null;
let scheduled = false;

/** The element to focus when an overlay opens. */
const OVERLAY_FOCUS: Record<Overlay, string> = {
    actions: 'ov-input', boards: 'ov-input', edit: 'ov-text', preview: 'q', settings: 'set-lang', access: 'ov-primary',
};

/** Redraws everything; the focus and the caret survive because each field keeps its id. */
function draw(): void {
    const active = document.activeElement as HTMLInputElement | null;
    const activeId = active?.id || null;
    const caret = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
    p.refresh();
    document.documentElement.lang = p.settings.lang;
    render(root, p);
    const overlayChanged = p.v.overlay !== drawnOverlay;
    drawnOverlay = p.v.overlay;
    const target = overlayChanged
        ? document.getElementById(p.v.overlay ? OVERLAY_FOCUS[p.v.overlay] : 'q')
        : (activeId && document.getElementById(activeId)) || document.getElementById(p.v.overlay ? OVERLAY_FOCUS[p.v.overlay] : 'q');
    if (target instanceof HTMLElement) {
        target.focus();
        if (!overlayChanged && caret && caret[0] !== null && target instanceof HTMLInputElement && target.type !== 'checkbox')
            target.setSelectionRange(caret[0], caret[1]);
    }
    document.getElementById(`row-${p.v.focus}`)?.scrollIntoView({block: 'nearest'});
    root.querySelector('.choice.chosen')?.scrollIntoView({block: 'nearest'});
}

/** Coalesces bursts of changes (a load, several events) into one drawing per frame. */
function schedule(): void {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; draw(); });
}

function listKeys(e: KeyboardEvent, rows: Array<{run: () => void}>): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        p.v.overlayIndex = Math.max(0, Math.min(rows.length - 1, p.v.overlayIndex + step));
        draw();
    } else if (e.key === 'Enter') {
        e.preventDefault();
        rows[p.v.overlayIndex]?.run();
    }
}

function overlayKeys(e: KeyboardEvent): void {
    const mod = MAC ? e.metaKey : e.ctrlKey;
    if (p.v.overlay === 'actions') listKeys(e, actionRows(p));
    else if (p.v.overlay === 'boards') listKeys(e, boardRows(p));
    else if (p.v.overlay === 'edit' && mod && e.key === 'Enter') {
        e.preventDefault();
        p.saveEdit(p.v.overlayQuery);
    }
}

function onKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const input = document.getElementById('q') as HTMLInputElement | null;
    const c = command(
        {key: e.key, meta: e.metaKey, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey},
        {
            mac: MAC,
            typingElsewhere: target?.id === 'snippet',
            queryEmpty: !p.v.query,
            queryTextSelected: Boolean(input && target === input && input.selectionStart !== input.selectionEnd),
            hasMarks: p.v.marks.ids.size > 0,
            overlay: p.v.overlay,
            canUndo: p.store.canUndo,
            onBoards: p.v.tab === 'boards',
        });
    if (c) {
        e.preventDefault();
        p.run(c);
    } else if (p.v.overlay) {
        overlayKeys(e);
    }
}

/** The copies the Rust side kept since the last time, oldest first. */
async function takeClips(): Promise<void> {
    for (const clip of await invoke<Clip[]>('take_clips'))
        p.store.addClip(clip);
}

async function main(): Promise<void> {
    await p.loadSettings();
    p.v.shortcut = await invoke<string>('open_shortcut');
    p.v.ocrEngine = await invoke<OcrEngine>('ocr_engine');
    p.store.ocrOn = p.v.ocrEngine !== 'none';
    p.store.onChange(schedule);
    await p.store.load();
    await takeClips();
    p.applyRetention();
    window.setInterval(() => p.applyRetention(), RETENTION_EVERY_MS);
    document.addEventListener('keydown', onKey);
    installPeek();
    await listen('clips', () => takeClips().catch(e => console.error('pastille: copies not taken', e)));
    await listen<{at: number}>('opened', e => p.opened(e.payload?.at ?? Date.now()));
    await listen<{reason: 'secret' | 'excluded'}>('ignored', e => p.countIgnored(e.payload.reason));
    await listen<{q: string}>('search', e => p.showSearch(e.payload.q));
    await listen('open-settings', () => p.open('settings'));
    // The menu's pause is done on the Rust side, which may run it before the interface loads.
    await listen('settings-changed', async () => {
        await p.loadSettings();
        draw();
    });
    await listen('shortcuts-changed', async () => {
        p.v.shortcut = await invoke<string>('open_shortcut');
        draw();
    });
    draw();
    // Drawn: the Rust side may show the palette now, if an opening waited for it.
    await invoke('ready');
    p.store.readUnreadImages().catch(e => console.error('pastille: OCR backlog', e));
}

main().catch(e => {
    root.textContent = words(p.settings.lang)('error.start', {error: String(e)});
});
