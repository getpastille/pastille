// SPDX-License-Identifier: MIT
// Small buttons on as many lines as they need, a few per line: St lays out a flow badly inside a
// scrolled box, so the lines are made by hand.

import St from 'gi://St';

/** A box of lines holding `actors`, at most `perLine` on each. */
export function lines(actors, perLine, style_class = '') {
    const box = new St.BoxLayout({vertical: true, style_class: `pastille-lines ${style_class}`.trim(), x_expand: true});
    for (let i = 0; i < actors.length; i += perLine) {
        const line = new St.BoxLayout({style_class: 'pastille-line'});
        for (const actor of actors.slice(i, i + perLine)) line.add_child(actor);
        box.add_child(line);
    }
    return box;
}
