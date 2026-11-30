// SPDX-License-Identifier: MIT
// The paste key, pressed by the shell itself in the app in front: a virtual keyboard of the
// compositor reaches every app, Wayland or X11, with no permission to ask. Terminals take
// Ctrl+Shift+V, since Ctrl+V means something else there.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';

import {isTerminal} from './clips.js';

/** Time for the palette to let go of the keyboard and the app to have the focus back. */
const PASTE_DELAY_MS = 60;

export class Paster {
    constructor(log) {
        this.log = log;
        this.device = null;
        this.timer = 0;
    }

    keyboard() {
        if (!this.device) {
            const seat = Clutter.get_default_backend().get_default_seat();
            this.device = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        }
        return this.device;
    }

    /** Presses the paste keys for the app `bundle` (a window class), once the palette is gone; then `done`. */
    pressFor(bundle, done = () => {}) {
        if (this.timer) GLib.source_remove(this.timer);
        this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, PASTE_DELAY_MS, () => {
            this.timer = 0;
            try {
                this.press(isTerminal(bundle));
            } catch (e) {
                this.log('error', `simulated paste failed: ${e.message}`);
            }
            done();
            return GLib.SOURCE_REMOVE;
        });
    }

    press(shifted) {
        const keyboard = this.keyboard();
        // The right-hand modifiers: letting them go leaves alone the left Ctrl the person may still
        // hold, from the Ctrl+V that asked for the next copy.
        const keys = shifted ? [Clutter.KEY_Control_R, Clutter.KEY_Shift_R] : [Clutter.KEY_Control_R];
        const now = () => GLib.get_monotonic_time();
        for (const key of keys) keyboard.notify_keyval(now(), key, Clutter.KeyState.PRESSED);
        keyboard.notify_keyval(now(), Clutter.KEY_v, Clutter.KeyState.PRESSED);
        keyboard.notify_keyval(now(), Clutter.KEY_v, Clutter.KeyState.RELEASED);
        for (const key of keys.reverse()) keyboard.notify_keyval(now(), key, Clutter.KeyState.RELEASED);
    }

    destroy() {
        if (this.timer) GLib.source_remove(this.timer);
        this.timer = 0;
        this.device?.run_dispose();
        this.device = null;
    }
}
