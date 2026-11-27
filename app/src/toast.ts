// SPDX-License-Identifier: GPL-2.0-or-later
// The capture bubble's page: the Rust side calls showToast with what was copied.

import {bubbleText, type CaptureOutcome} from './bubble';

declare global {
    interface Window { showToast: (outcome: CaptureOutcome) => void }
}

window.showToast = outcome => {
    const bubble = document.getElementById('bubble');
    if (!bubble) return;
    bubble.dataset.kind = outcome.kind;
    bubble.querySelector('.bubble-text')!.textContent = bubbleText(outcome);
};
