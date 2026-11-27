// SPDX-License-Identifier: GPL-2.0-or-later
// What opens over the list, one at a time: actions, boards, preview, editor, settings, permission.

import {convertFileSrc} from '@tauri-apps/api/core';
import {recognize} from '@clipdeck/core/recognize';

import {availableActions, filterActions} from './actions';
import {MOD, type Palette} from './controller';
import {h} from './dom';
import {LANGS, words} from './i18n';
import {CAPTURE_SHORTCUTS, KEEP_DAYS, OPEN_SHORTCUTS, median} from './settings';
import type {Settings} from './types';
import {pretty} from './view';

export function renderOverlay(p: Palette): HTMLElement | null {
    switch (p.v.overlay) {
    case 'actions': return actionsMenu(p);
    case 'boards': return boardPicker(p);
    case 'preview': return previewSheet(p);
    case 'edit': return editor(p);
    case 'settings': return settingsSheet(p);
    case 'access': return accessCard(p);
    case 'screen': return screenCard(p);
    default: return null;
    }
}

function sheet(label: string, ...children: Array<HTMLElement | null>): HTMLElement {
    return h('section', {class: 'sheet', role: 'dialog', 'aria-label': label, 'aria-modal': 'true'}, ...children);
}

function filterInput(p: Palette, placeholder: string): HTMLElement {
    return h('input', {id: 'ov-input', class: 'sheet-input', type: 'text', placeholder, 'aria-label': placeholder,
        value: p.v.overlayQuery, autocomplete: 'off', spellcheck: 'false',
        onInput: (e: Event) => {
            p.v.overlayQuery = (e.target as HTMLInputElement).value;
            p.v.overlayIndex = 0;
            p.redraw();
        }});
}

/** A list whose rows run edge to edge; the chosen one is tinted, nothing more. */
function choices(rows: Array<{label: string, keys?: string, run: () => void}>, index: number, label: string): HTMLElement {
    return h('div', {class: 'choices', role: 'listbox', 'aria-label': label},
        ...rows.map((r, i) => h('div', {role: 'option', class: i === index ? 'choice chosen' : 'choice',
            'aria-selected': String(i === index), onClick: r.run},
        h('span', {}, r.label), r.keys ? h('kbd', {}, r.keys) : null)));
}

export function actionRows(p: Palette) {
    return filterActions(availableActions(p), p.v.overlayQuery).map(a => ({
        label: a.label, keys: a.keys, run: () => { p.closeOverlay(); a.run(); },
    }));
}

function actionsMenu(p: Palette): HTMLElement {
    const w = p.w;
    return sheet(w('actions.title'), filterInput(p, w('actions.filter')),
        choices(actionRows(p), p.v.overlayIndex, w('actions.title')));
}

export function boardRows(p: Palette) {
    const w = p.w;
    const typed = p.v.overlayQuery.trim();
    const needle = typed.toLowerCase();
    const boards = p.store.boardsByUse().filter(b => p.boardName(b).toLowerCase().includes(needle));
    const rows = boards.map(b => ({
        label: p.boardName(b), keys: String(b.items.length),
        run: () => p.pinTo(b.id),
    }));
    const exact = boards.some(b => p.boardName(b).toLowerCase() === needle);
    if (typed && !exact)
        rows.push({label: w('boards.create', {name: typed}), keys: '', run: () => p.createBoardAndPin(typed)});
    return rows;
}

function boardPicker(p: Palette): HTMLElement {
    const w = p.w;
    return sheet(w('boards.title'), filterInput(p, w('boards.new')), choices(boardRows(p), p.v.overlayIndex, w('boards.title')));
}

function previewSheet(p: Palette): HTMLElement {
    const w = p.w;
    const item = p.v.subject;
    let body: HTMLElement = h('p', {}, '');
    if (item?.kind === 'image' && item.imagePath)
        body = h('img', {class: 'preview-image', src: convertFileSrc(item.imagePath), alt: item.ocrText ?? ''});
    else if (item?.kind === 'file')
        body = h('ul', {class: 'preview-files'}, ...(item.files ?? []).map(f => h('li', {}, f)));
    else if (item)
        body = h('pre', {class: 'preview-text'}, item.text);
    const seen = item ? recognize(item) : {};
    return sheet(w('preview.title'),
        h('div', {class: 'sheet-head'}, h('strong', {}, w('preview.title')), h('kbd', {}, `${MOD}Y`)),
        seen.swatch ? h('div', {class: 'preview-swatch', style: `background-color: ${seen.swatch}`}) : null,
        h('div', {class: 'sheet-body'}, body));
}

function editor(p: Palette): HTMLElement {
    const w = p.w;
    return sheet(w('edit.title'),
        h('div', {class: 'sheet-head'}, h('strong', {}, w('edit.title')), h('span', {class: 'muted'}, w('edit.hint', {mod: MOD}))),
        h('textarea', {id: 'ov-text', class: 'editor', 'aria-label': w('edit.title'), spellcheck: 'false',
            onInput: (e: Event) => { p.v.overlayQuery = (e.target as HTMLTextAreaElement).value; }},
        p.v.overlayQuery));
}

function field(id: string, label: string, control: HTMLElement): HTMLElement {
    control.id = id;
    return h('div', {class: 'field'}, h('label', {for: id}, label), control);
}

function select<T extends string | number>(value: T, options: Array<[T, string]>, onPick: (v: T) => void): HTMLElement {
    return h('select', {onChange: (e: Event) => {
        const raw = (e.target as HTMLSelectElement).value;
        const picked = options.find(([v]) => String(v) === raw);
        if (picked) onPick(picked[0]);
    }}, ...options.map(([v, label]) => h('option', {value: String(v), selected: v === value}, label)));
}

function toggleField(p: Palette, key: keyof Settings, label: string): HTMLElement {
    const id = `set-${key}`;
    return h('div', {class: 'field check'},
        h('input', {id, type: 'checkbox', checked: Boolean(p.settings[key]),
            onChange: (e: Event) => p.saveSettings({...p.settings, [key]: (e.target as HTMLInputElement).checked})}),
        h('label', {for: id}, label));
}

function settingsSheet(p: Palette): HTMLElement {
    const w = p.w;
    const s = p.settings;
    const save = (patch: Partial<Settings>) => p.saveSettings({...s, ...patch});
    const speed = median(p.v.openTimes);
    const excluded = s.excludedApps.length
        ? h('ul', {class: 'excluded'}, ...s.excludedApps.map(app => h('li', {},
            h('span', {}, app.name),
            h('button', {class: 'link', 'aria-label': w('settings.allow', {app: app.name}), onClick: () => p.allow(app.bundle)},
                w('settings.allow', {app: app.name})))))
        : h('p', {class: 'muted'}, w('settings.noExcluded', {mod: MOD}));
    return sheet(w('settings.title'),
        h('div', {class: 'sheet-head'}, h('strong', {}, w('settings.title')), h('kbd', {}, `${MOD},`)),
        h('div', {class: 'sheet-body settings'},
            field('set-lang', w('settings.language'),
                select(s.lang, LANGS.map(l => [l, words(l)('lang.name')]), lang => save({lang}))),
            field('set-open', w('settings.open'),
                select(s.openShortcut, OPEN_SHORTCUTS.map(k => [k, pretty(k)]), openShortcut => save({openShortcut}))),
            field('set-capture', w('settings.capture'),
                select(s.captureShortcut, CAPTURE_SHORTCUTS.map(k => [k, pretty(k)]), captureShortcut => save({captureShortcut}))),
            p.v.captureTaken ? h('p', {class: 'muted warn'}, w('settings.captureTaken', {key: pretty(s.captureShortcut)})) : null,
            field('set-keep', w('settings.keep'),
                select(s.keepDays, KEEP_DAYS.map(d => [d, w(`keep.${d}`)]), keepDays => save({keepDays}))),
            toggleField(p, 'cleanLinks', w('settings.cleanLinks')),
            toggleField(p, 'rejoinPdf', w('settings.rejoinPdf')),
            toggleField(p, 'hideSecrets', w('settings.hideSecrets')),
            toggleField(p, 'openAtLogin', w('settings.openAtLogin')),
            toggleField(p, 'paused', w('settings.paused')),
            h('div', {class: 'field stacked'}, h('span', {class: 'label'}, w('settings.excluded')), excluded),
            h('p', {class: 'muted speed'}, speed === null
                ? w('settings.speedUnknown')
                : w('settings.speed', {ms: speed, n: p.v.openTimes.length}))));
}

function screenCard(p: Palette): HTMLElement {
    const w = p.w;
    return sheet(w('screen.title'),
        h('div', {class: 'access'},
            h('span', {class: 'pastille big', 'aria-hidden': 'true'}),
            h('strong', {}, w('screen.title')),
            h('p', {}, w('screen.text')),
            h('div', {class: 'buttons'},
                h('button', {id: 'ov-primary', class: 'primary', onClick: () => p.openScreenRecordingSettings()}, w('access.open')),
                h('button', {class: 'secondary', onClick: () => p.closeOverlay()}, w('screen.later')))));
}

function accessCard(p: Palette): HTMLElement {
    const w = p.w;
    return sheet(w('access.title'),
        h('div', {class: 'access'},
            h('span', {class: 'pastille big', 'aria-hidden': 'true'}),
            h('strong', {}, w('access.title')),
            h('p', {}, w('access.text')),
            h('div', {class: 'buttons'},
                h('button', {id: 'ov-primary', class: 'primary', onClick: () => p.openAccessSettings()}, w('access.open')),
                h('button', {class: 'secondary', onClick: () => p.copyInstead()}, w('access.copy'))),
            h('p', {class: 'muted'}, w('access.waiting'))));
}
