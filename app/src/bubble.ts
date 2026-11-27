// SPDX-License-Identifier: GPL-2.0-or-later
// The words of the bubble shown after a capture: what went on the clipboard.

import {isLang, plural, words} from './i18n.ts';

/** What the Rust side reports after a capture. */
export interface CaptureOutcome {
    kind: 'text' | 'image';
    lines: number;
    lang: string;
}

export function bubbleText(outcome: CaptureOutcome): string {
    const w = words(isLang(outcome.lang) ? outcome.lang : 'en');
    return outcome.kind === 'text' ? plural(w, 'bubble.text', outcome.lines) : w('bubble.image');
}
