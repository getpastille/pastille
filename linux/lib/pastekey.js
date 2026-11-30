// SPDX-License-Identifier: MIT
// The paste key, taken from every app while copies wait to be pasted one by one, as the Mac app's
// event tap does: the shell grabs Ctrl+V (and Ctrl+Shift+V, the terminals' paste) and tells the
// palette instead, which puts the next copy on the clipboard and presses the key itself. The grab
// is let go while Pastille presses it, so its own key reaches the app.

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const PASTE_KEYS = ['<Control>v', '<Control><Shift>v'];
/**
 * After Pastille's own key: time for the shell to deliver it before the key is taken again (a
 * loaded shell was seen taking more than 80 ms). A paste key pressed meanwhile reaches the app and
 * pastes the copy just pasted again; moving to the next field takes a person longer than that.
 */
const REGRAB_MS = 200;

export class PasteKey {
    /**
     * @param {object} deps
     * @param {() => void} deps.onPress  the person pressed the paste key in an app
     * @param {(level: string, message: string) => void} deps.log
     */
    constructor({onPress, log}) {
        this.onPress = onPress;
        this.log = log;
        this.wanted = false;
        /** Pastille is pressing the paste key itself: the key is not taken until it is done. */
        this.pressing = false;
        this.actions = new Set();
        this.signal = 0;
        this.timer = 0;
    }

    arm() {
        this.wanted = true;
        if (!this.pressing && !this.timer) this._grab();
    }

    disarm() {
        this.wanted = false;
        this._clearTimer();
        this._ungrab();
    }

    /** Pastille is about to press the paste key itself: let it through. */
    release() {
        this.pressing = true;
        this._clearTimer();
        this._ungrab();
    }

    /** Pastille's own key was pressed: take the key again, if copies still wait. */
    resume() {
        this.pressing = false;
        this._clearTimer();
        this.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, REGRAB_MS, () => {
            this.timer = 0;
            if (this.wanted) this._grab();
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        this.disarm();
    }

    _grab() {
        if (this.actions.size) return;
        const display = global.display;
        for (const accel of PASTE_KEYS) {
            const action = display.grab_accelerator(accel, Meta.KeyBindingFlags.NONE);
            if (action === Meta.KeyBindingAction.NONE) {
                this.log('warn', `the paste key ${accel} could not be taken`);
                continue;
            }
            // Only over apps: in the overview or a menu (the palette's own field), Ctrl+V is theirs.
            Main.wm.allowKeybinding(Meta.external_binding_name_for_action(action), Shell.ActionMode.NORMAL);
            this.actions.add(action);
        }
        this.signal = display.connect('accelerator-activated', (_display, action) => {
            if (this.actions.has(action)) this.onPress();
        });
    }

    _ungrab() {
        const display = global.display;
        if (this.signal) display.disconnect(this.signal);
        this.signal = 0;
        for (const action of this.actions) {
            Main.wm.allowKeybinding(Meta.external_binding_name_for_action(action), Shell.ActionMode.NONE);
            display.ungrab_accelerator(action);
        }
        this.actions.clear();
    }

    _clearTimer() {
        if (this.timer) GLib.source_remove(this.timer);
        this.timer = 0;
    }
}
