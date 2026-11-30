// SPDX-License-Identifier: MIT
// Pastille's icon in the top bar, as its menu bar icon on the Mac: a click opens the palette, a
// right click shows the menu (open, don't keep the next copy, pause, settings). It shows a check
// for a moment after a paste, and "2/4" while copies wait to be pasted one by one.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

/** The words only the native app says, as macOS/Sources/Pastille/Words.swift. */
export function menuWords(lang, paused) {
    return lang === 'fr'
        ? {open: 'Ouvrir Pastille', skipNext: 'Ne pas garder la prochaine copie',
            pause: paused ? 'Reprendre' : 'Pause d’une heure', resume: 'Reprendre', pauseHour: 'Pause d’une heure',
            settings: 'Réglages…'}
        : {open: 'Open Pastille', skipNext: 'Don’t keep the next copy',
            pause: paused ? 'Resume recording' : 'Pause for an hour', resume: 'Resume recording', pauseHour: 'Pause for an hour',
            settings: 'Settings…'};
}

export const Indicator = GObject.registerClass(
class PastilleIndicator extends PanelMenu.Button {
    /**
     * @param {string} dir  the extension's folder, for its icons
     * @param {object} hooks  open(), settings(), togglePause(), toggleSkipNext(), state() -> {lang, paused, skipsNext}
     */
    _init(dir, hooks) {
        super._init(0.5, 'Pastille', false);
        this._hooks = hooks;
        this._icons = {
            tray: Gio.FileIcon.new(Gio.File.new_for_path(`${dir}/icons/pastille-tray-symbolic.svg`)),
            check: Gio.FileIcon.new(Gio.File.new_for_path(`${dir}/icons/pastille-tray-check-symbolic.svg`)),
        };
        this._icon = new St.Icon({gicon: this._icons.tray, style_class: 'system-status-icon'});
        this._queue = new St.Label({y_align: Clutter.ActorAlign.CENTER, style_class: 'pastille-queue', visible: false});
        const box = new St.BoxLayout({style_class: 'panel-status-menu-box'});
        box.add_child(this._icon);
        box.add_child(this._queue);
        this.add_child(box);
        this._flashId = 0;
        this.menu.connect('open-state-changed', (_menu, open) => {
            if (open) this._fillMenu();
        });
    }

    vfunc_event(event) {
        const type = event.type();
        if (type === Clutter.EventType.BUTTON_PRESS && event.get_button() === Clutter.BUTTON_PRIMARY) {
            this._hooks.open();
            return Clutter.EVENT_STOP;
        }
        if (type === Clutter.EventType.TOUCH_BEGIN) {
            this._hooks.open();
            return Clutter.EVENT_STOP;
        }
        return super.vfunc_event(event);
    }

    _fillMenu() {
        const {lang, paused, skipsNext} = this._hooks.state();
        const w = menuWords(lang, paused);
        this.menu.removeAll();
        this.menu.addAction(w.open, () => this._hooks.open());
        const skip = new PopupMenu.PopupSwitchMenuItem(w.skipNext, skipsNext);
        skip.connect('toggled', () => this._hooks.toggleSkipNext());
        this.menu.addMenuItem(skip);
        this.menu.addAction(w.pause, () => this._hooks.togglePause());
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction(w.settings, () => this._hooks.settings());
    }

    /** A check for a moment: the paste went. */
    showPasted() {
        this._icon.gicon = this._icons.check;
        if (this._flashId) GLib.source_remove(this._flashId);
        this._flashId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 700, () => {
            this._flashId = 0;
            this._icon.gicon = this._icons.tray;
            return GLib.SOURCE_REMOVE;
        });
    }

    /** How far the copies pasted one by one are ("2/4"), or nothing once none wait. */
    showQueue(progress) {
        this._queue.text = progress ? `${progress.done}/${progress.total}` : '';
        this._queue.visible = Boolean(progress);
    }

    /** Where the palette drops down from: under this icon. */
    anchor() {
        const [x, y] = this.get_transformed_position();
        return {x, y, width: this.width, height: this.height};
    }

    _onDestroy() {
        if (this._flashId) GLib.source_remove(this._flashId);
        this._flashId = 0;
        super._onDestroy();
    }
});
