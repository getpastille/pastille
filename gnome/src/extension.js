// Clipdeck : historique du presse-papier, tableaux de snippets, pile de collage.
// Tout reste sur la machine (OCR via tesseract local).

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import * as M from './lib/core/model.js';
import {Storage} from './lib/storage.js';
import {expandTemplate} from './lib/core/template.js';
import {Indicator} from './lib/indicator.js';
import {readClipboard, writeClipboard, watchClipboard, focusedWmClass, Paster} from './lib/clipboard.js';
import {ocrAvailable, recognize} from './lib/ocr.js';

const newId = () => GLib.uuid_string_random();

/** '<Control><Shift>v' → 'Ctrl+Maj+V' */
function prettyAccel(accel) {
    if (!accel)
        return '—';
    const names = {control: 'Ctrl', primary: 'Ctrl', shift: 'Maj', alt: 'Alt', super: 'Super'};
    const mods = [...accel.matchAll(/<(\w+)>/g)].map(m => names[m[1].toLowerCase()] ?? m[1]);
    return [...mods, accel.replace(/<\w+>/g, '').toUpperCase()].join('+');
}

const count = list => list.length === 1 ? '1 élément' : `${list.length} éléments`;
const plural = list => list.length > 1 ? 's' : '';

export default class ClipdeckExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._storage = new Storage();
        this.state = this._storage.load();
        this._activeBoardId = this.state.boards[0].id;
        this._paster = new Paster();
        this._readSeq = 0;

        this._indicator = new Indicator(this);
        this._indicator.setPaused(this.paused);
        Main.panel.addToStatusArea(this.uuid, this._indicator);

        this._unwatch = watchClipboard(() => this._onClipboardChanged());
        this._settingsId = this._settings.connect('changed::paused',
            () => this._indicator.setPaused(this.paused));

        const mode = Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW;
        Main.wm.addKeybinding('toggle-menu', this._settings, Meta.KeyBindingFlags.NONE, mode,
            () => this._indicator.menu.toggle());
        Main.wm.addKeybinding('paste-next-in-stack', this._settings, Meta.KeyBindingFlags.NONE, mode,
            () => this.pasteFromStack());
    }

    disable() {
        Main.wm.removeKeybinding('toggle-menu');
        Main.wm.removeKeybinding('paste-next-in-stack');
        this._unwatch?.();
        this._settings?.disconnect(this._settingsId);
        this._paster?.destroy();
        this._indicator?.destroy();
        this._storage?.destroy();
        this._unwatch = this._paster = this._indicator = this._storage = this._settings = null;
        this.state = null;
    }

    // --- Capture -----------------------------------------------------------

    get paused() {
        return this._settings.get_boolean('paused');
    }

    _isIgnoredApp() {
        const wm = focusedWmClass().toLowerCase();
        return wm && this._settings.get_strv('ignored-apps').some(a => wm.includes(a.toLowerCase()));
    }

    async _onClipboardChanged() {
        if (this.paused || this._isIgnoredApp())
            return;
        const seq = ++this._readSeq;
        let data;
        try {
            data = await readClipboard();
        } catch (e) {
            logError(e, 'Clipdeck: lecture du presse-papier');
            return;
        }
        // Le contenu a encore changé pendant la lecture, ou l'extension est coupée.
        if (!data || seq !== this._readSeq || !this._storage)
            return;

        const {imageBytes, ...fields} = data;
        const item = {...fields, id: newId(), createdAt: Date.now()};
        if (imageBytes)
            item.imagePath = this._storage.writeImage(item.hash, imageBytes);

        const known = this.state.items.some(i => i.hash === item.hash);
        this._update(M.addItem(this.state, item, this._settings.get_int('history-size')));
        if (item.kind === 'image' && !known)
            this._ocr(this.state.items[0]);
    }

    async _ocr(item) {
        if (!this._settings.get_boolean('enable-ocr') || !ocrAvailable())
            return;
        const text = await recognize(item.imagePath, this._settings.get_string('ocr-languages'));
        if (text && this.state)
            this._update(M.setOcr(this.state, item.id, text));
    }

    _update(state) {
        this.state = state;
        this._storage.save(state);
        this._indicator.refresh();
    }

    // --- Actions appelées par le menu ---------------------------------------

    paste(item, {template = false} = {}) {
        const text = template && item.text
            ? expandTemplate(item.text, {clipboard: this.state.items[0]?.text ?? ''})
            : undefined;
        writeClipboard(item, p => this._storage.readImage(p), text);
        this._paster.paste();
    }

    pasteFromStack(id) {
        const target = id ?? this.state.stack[0]?.id;
        const item = this.state.stack.find(i => i.id === target);
        if (!item) {
            Main.notify('Clipdeck', 'La pile de collage est vide.');
            return;
        }
        this._update(M.removeFromStack(this.state, item.id));
        this.paste(item, {template: true});
    }

    menuShortcut() {
        return prettyAccel(this._settings.get_strv('toggle-menu')[0]);
    }

    stackShortcut() {
        return prettyAccel(this._settings.get_strv('paste-next-in-stack')[0]);
    }

    activeBoard() {
        return this.state.boards.find(b => b.id === this._activeBoardId) ?? this.state.boards[0];
    }

    setActiveBoard(id) {
        this._activeBoardId = id;
        this._indicator.refresh();
    }

    /** Étoile tout si au moins un élément ne l'a pas, sinon l'enlève partout. */
    toggleStar(items) {
        const starred = items.some(i => !i.starred);
        this._update(M.setStarred(this.state, items.map(i => i.id), starred));
        this._feedback(starred ? `Gardé${plural(items)}` : `Plus gardé${plural(items)}`);
    }

    removeItems(ids) {
        this._update(M.removeItems(this.state, ids));
        this._feedback(`${count(ids)} supprimé${plural(ids)}`);
    }

    copy(item) {
        writeClipboard(item, p => this._storage.readImage(p));
        this._feedback('Copié dans le presse-papier');
    }

    clearHistory() {
        this._update(M.clearHistory(this.state));
        this._feedback('Historique vidé (éléments ★ gardés)');
    }

    pin(items) {
        const board = this.activeBoard();
        this._update(items.reduce((s, item) => M.pinToBoard(s, board.id, item, newId()), this.state));
        this._feedback(`${count(items)} épinglé${plural(items)} dans « ${board.name} »`);
    }

    unpin(boardId, itemIds) {
        this._update(M.unpinItems(this.state, boardId, itemIds));
        this._feedback(`${count(itemIds)} retiré${plural(itemIds)} du tableau`);
    }

    addBoard(name) {
        const id = newId();
        this._activeBoardId = id;
        this._update(M.addBoard(this.state, id, name));
    }

    removeBoard(id) {
        this._update(M.removeBoard(this.state, id));
        this._activeBoardId = this.state.boards[0].id;
        this._indicator.refresh();
    }

    addSnippet(text) {
        const hash = GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, text, -1);
        const item = {id: newId(), kind: 'text', text, hash, createdAt: Date.now()};
        this._update(M.pinToBoard(this.state, this.activeBoard().id, item, item.id));
    }

    pushStack(items) {
        this._update(items.reduce((s, item) => M.pushStack(s, item, newId()), this.state));
        this._feedback(`Ajouté à la pile (${this.state.stack.length})`);
    }

    _feedback(text) {
        if (!this._indicator.flash(text))
            Main.notify('Clipdeck', text);
    }

    removeFromStack(ids) {
        this._update(M.removeStackItems(this.state, ids));
    }

    clearStack() {
        this._update(M.clearStack(this.state));
    }

    exportBoard(board) {
        try {
            const path = this._storage.exportBoardToFile(board);
            Main.notify('Clipdeck', `Tableau exporté : ${path}`);
        } catch (e) {
            logError(e, 'Clipdeck: export');
            Main.notify('Clipdeck', `Échec de l’export : ${e.message}`);
        }
    }

    importInbox() {
        let files;
        try {
            files = this._storage.takeInbox();
        } catch (e) {
            Main.notify('Clipdeck', `Import impossible : ${e.message}`);
            return;
        }
        if (files.length === 0) {
            Main.notify('Clipdeck', `Déposez des fichiers .clipdeck.json dans ${this._storage.shareDir()}/inbox`);
            return;
        }
        let state = this.state;
        const report = files.map(({name, data, error}) => {
            if (error)
                return `✗ ${name} : ${error}`;
            try {
                state = M.importBoard(state, this._storage.materializeImages(data), newId);
                return `✓ ${name}`;
            } catch (e) {
                return `✗ ${name} : ${e.message}`;
            }
        });
        this._update(state);
        Main.notify('Clipdeck', report.join('\n'));
    }

    togglePause() {
        this._settings.set_boolean('paused', !this.paused);
        this._indicator.refresh();
    }

    openPreferences() {
        super.openPreferences();
    }
}
