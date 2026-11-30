// SPDX-License-Identifier: MIT
// Installed only in the throwaway headless shell of linux/test/shell.sh, never in a real session:
// unsafe mode lets the tests drive that shell through org.gnome.Shell.Eval.
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class TestHelper extends Extension {
    enable() {
        global.context.unsafe_mode = true;
    }

    disable() {
        global.context.unsafe_mode = false;
    }
}
