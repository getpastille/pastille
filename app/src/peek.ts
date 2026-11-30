// SPDX-License-Identifier: MIT
// A larger look at an image copy while the pointer rests on its row, like a tooltip. The palette
// redraws its rows on every move, so the card lives on <body> and finds its row again by id.

import {h} from './dom';

const DELAY_MS = 300;
const GAP_PX = 6;
const MARGIN_PX = 8;
const INDENT_PX = 36;

let timer = 0;
let wanted: string | null = null;
let card: HTMLElement | null = null;

/** Shows `src` beside the row `rowId` once the pointer has rested on it. */
export function showPeek(rowId: string, src: string): void {
    if (wanted === src)
        return;
    hidePeek();
    wanted = src;
    timer = window.setTimeout(() => open(rowId, src), DELAY_MS);
}

export function hidePeek(): void {
    window.clearTimeout(timer);
    wanted = null;
    card?.remove();
    card = null;
}

/** Any key, scroll, or the pointer leaving the window puts the card away. */
export function installPeek(): void {
    document.addEventListener('keydown', hidePeek, true);
    document.addEventListener('wheel', hidePeek, {capture: true, passive: true});
    document.documentElement.addEventListener('mouseleave', hidePeek);
    window.addEventListener('blur', hidePeek);
}

function open(rowId: string, src: string): void {
    const row = document.getElementById(rowId);
    if (!row) {
        hidePeek();
        return;
    }
    const rect = row.getBoundingClientRect();
    const below = rect.top + rect.height / 2 < window.innerHeight / 2;
    const left = Math.max(MARGIN_PX, Math.min(rect.left + INDENT_PX, window.innerWidth - MARGIN_PX - 240));
    const place = below
        ? `top: ${rect.bottom + GAP_PX}px; left: ${left}px`
        : `bottom: ${window.innerHeight - rect.top + GAP_PX}px; left: ${left}px`;
    card = h('div', {class: 'peek', style: place, 'aria-hidden': 'true'}, h('img', {src, alt: ''}));
    document.body.append(card);
}
