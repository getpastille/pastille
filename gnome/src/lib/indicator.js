// Menu du panneau : Historique (recherche + filtres), Tableaux, Pile.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import {ensureActorVisibleInScrollView as ensureVisible} from 'resource:///org/gnome/shell/misc/animationUtils.js';

import {search, dayBucket} from './core/search.js';

const MAX_ROWS = 60;
const SEARCH_DEBOUNCE_MS = 60;
const FLASH_MS = 1600;
const DIGITS = [Clutter.KEY_1, Clutter.KEY_2, Clutter.KEY_3, Clutter.KEY_4, Clutter.KEY_5,
    Clutter.KEY_6, Clutter.KEY_7, Clutter.KEY_8, Clutter.KEY_9];
const KIND_ICONS = {
    text: 'format-justify-left-symbolic',
    link: 'insert-link-symbolic',
    code: 'utilities-terminal-symbolic',
    image: 'image-x-generic-symbolic',
    file: 'folder-documents-symbolic',
};
const KIND_LABELS = {text: 'Texte', link: 'Lien', code: 'Code', image: 'Image', file: 'Fichiers'};
const FILTERS = [
    ['all', 'Tout'], ['text', 'Texte'], ['link', 'Liens'],
    ['image', 'Images'], ['file', 'Fichiers'], ['code', 'Code'],
];

function preview(item) {
    if (item.kind === 'file')
        return item.uris.map(u => decodeURIComponent(u.replace(/^file:\/\//, '')).split('/').pop()).join(', ');
    if (item.kind === 'image')
        return item.ocrText ? `🖼 ${item.ocrText}` : 'Image';
    return item.text.replace(/\s+/g, ' ').trim();
}

function ago(ts) {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60)
        return 'à l’instant';
    if (s < 3600)
        return `${Math.floor(s / 60)} min`;
    if (s < 86400)
        return `${Math.floor(s / 3600)} h`;
    return `${Math.floor(s / 86400)} j`;
}

const iconButton = (icon, tip, onClick) => {
    const b = new St.Button({
        style_class: 'clipdeck-icon-btn', can_focus: true, accessible_name: tip,
        child: new St.Icon({icon_name: icon, icon_size: 14}),
    });
    b.connect('clicked', () => onClick());
    return b;
};

const textButton = (label, onClick, active = false) => {
    const b = new St.Button({
        label, can_focus: true,
        style_class: `clipdeck-chip${active ? ' active' : ''}`,
    });
    b.connect('clicked', () => onClick());
    return b;
};

export const Indicator = GObject.registerClass(
class ClipdeckIndicator extends PanelMenu.Button {
    _init(app) {
        super._init(0.5, 'Clipdeck');
        this._app = app;
        this._tab = 'history';
        this._filter = 'all';

        this._gicon = Gio.icon_new_for_string(`${app.path}/icons/clipdeck-symbolic.svg`);
        this._icon = new St.Icon({gicon: this._gicon, style_class: 'system-status-icon'});
        this.add_child(this._icon);

        this.menu.box.add_style_class_name('clipdeck-menu');
        const root = new St.BoxLayout({vertical: true, style_class: 'clipdeck-root'});
        this.menu.box.add_child(root);

        const header = new St.BoxLayout({style_class: 'clipdeck-header'});
        header.add_child(new St.Icon({gicon: this._gicon, icon_size: 22, style_class: 'clipdeck-logo'}));
        const titles = new St.BoxLayout({vertical: true, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        titles.add_child(new St.Label({text: 'Clipdeck', style_class: 'clipdeck-title'}));
        this._subtitle = new St.Label({text: '', style_class: 'clipdeck-subtitle'});
        titles.add_child(this._subtitle);
        header.add_child(titles);
        this._kbdHint = new St.Label({text: '', style_class: 'clipdeck-kbd', y_align: Clutter.ActorAlign.CENTER});
        header.add_child(this._kbdHint);
        root.add_child(header);

        this._search = new St.Entry({
            hint_text: 'Rechercher… (texte, images, liens, fichiers)',
            can_focus: true, style_class: 'clipdeck-search',
            primary_icon: new St.Icon({icon_name: 'edit-find-symbolic', style_class: 'clipdeck-search-icon'}),
        });
        this._search.clutter_text.connect('text-changed', () => this._queueRefresh());
        this._search.clutter_text.connect('activate', () => this._activateFirst());
        this._search.clutter_text.connect('key-press-event', (_a, ev) => {
            if (ev.get_key_symbol() === Clutter.KEY_Down) {
                this._rows[0]?.grab_key_focus();
                return Clutter.EVENT_STOP;
            }
            return this._onShortcut(ev);
        });
        root.add_child(this._search);

        this._tabs = new St.BoxLayout({style_class: 'clipdeck-tabs', x_expand: true});
        root.add_child(this._tabs);
        this._toolbar = new St.BoxLayout({style_class: 'clipdeck-toolbar'});
        root.add_child(this._toolbar);

        this._list = new St.BoxLayout({vertical: true, style_class: 'clipdeck-list'});
        this._scroll = new St.ScrollView({
            style_class: 'clipdeck-scroll', overlay_scrollbars: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC,
            child: this._list,
        });
        root.add_child(this._scroll);

        this._keys = new St.Label({style_class: 'clipdeck-keys', x_align: Clutter.ActorAlign.CENTER});
        root.add_child(this._keys);
        this._footer = new St.BoxLayout({style_class: 'clipdeck-footer'});
        root.add_child(this._footer);

        this.menu.connect('open-state-changed', (_m, open) => {
            if (!open) {
                this._confirmClear = false;
                return;
            }
            this.refresh();
            GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                this._search.grab_key_focus();
                return GLib.SOURCE_REMOVE;
            });
        });
    }

    destroy() {
        [this._searchId, this._flashId].forEach(id => id && GLib.source_remove(id));
        this._searchId = this._flashId = 0;
        super.destroy();
    }

    _queueRefresh() {
        if (this._searchId)
            GLib.source_remove(this._searchId);
        this._searchId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SEARCH_DEBOUNCE_MS, () => {
            this._searchId = 0;
            this.refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Retour immédiat dans l'en-tête (au lieu d'une notification système). */
    flash(text) {
        if (!this.menu.isOpen)
            return false;
        this._flashText = text;
        if (this._flashId)
            GLib.source_remove(this._flashId);
        this._flashId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, FLASH_MS, () => {
            this._flashId = 0;
            this._flashText = null;
            this._updateSubtitle();
            return GLib.SOURCE_REMOVE;
        });
        this._updateSubtitle();
        return true;
    }

    _updateSubtitle() {
        const state = this._app.state;
        if (this._flashText) {
            this._subtitle.text = `✓ ${this._flashText}`;
            this._subtitle.add_style_class_name('flash');
            return;
        }
        this._subtitle.remove_style_class_name('flash');
        const ocr = state.items.filter(i => i.ocrText).length;
        this._subtitle.text = this._app.paused
            ? 'En pause : rien n’est enregistré'
            : `${state.items.length} éléments${ocr ? ` · ${ocr} images lues` : ''} · 100 % local`;
    }

    _onShortcut(ev) {
        const ctrl = ev.get_state() & Clutter.ModifierType.CONTROL_MASK;
        const n = DIGITS.indexOf(ev.get_key_symbol());
        if (ctrl && n >= 0 && this._shown?.[n]) {
            this._activate(this._shown[n]);
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    setPaused(paused) {
        if (paused)
            this._icon.add_style_class_name('clipdeck-paused');
        else
            this._icon.remove_style_class_name('clipdeck-paused');
    }

    refresh() {
        if (!this.menu.isOpen)
            return;
        const state = this._app.state;
        this._updateSubtitle();
        this._kbdHint.text = this._app.menuShortcut();
        this._rows = [];
        this._renderTabs(state);
        this._toolbar.destroy_all_children();
        this._list.destroy_all_children();
        if (this._tab === 'history')
            this._renderHistory(state);
        else if (this._tab === 'boards')
            this._renderBoards(state);
        else
            this._renderStack(state);
        this._renderFooter();
        this._keys.text = this._shown?.length
            ? '↵ coller  ·  Ctrl+1…9  ·  ↑↓  ·  Suppr'
            : '';
    }

    _setTab(tab) {
        this._tab = tab;
        this.refresh();
    }

    _renderTabs(state) {
        this._tabs.destroy_all_children();
        const tab = (label, key) => {
            const b = new St.Button({
                label, x_expand: true, can_focus: true,
                style_class: `clipdeck-tab${this._tab === key ? ' active' : ''}`,
            });
            b.connect('clicked', () => this._setTab(key));
            this._tabs.add_child(b);
        };
        tab('Historique', 'history');
        tab('Tableaux', 'boards');
        tab(`Pile · ${state.stack.length}`, 'stack');
    }

    _renderHistory(state) {
        for (const [key, label] of FILTERS) {
            this._toolbar.add_child(textButton(label, () => {
                this._filter = key;
                this.refresh();
            }, this._filter === key));
        }
        const query = this._search.text.trim();
        const found = search(state.items, query, this._filter);
        this._shown = found.slice(0, MAX_ROWS);
        if (found.length === 0) {
            if (query)
                this._empty('edit-find-symbolic', 'Aucun résultat', `Rien ne contient « ${query} ». Les images sont cherchées par leur texte (OCR).`);
            else
                this._empty('edit-paste-symbolic', 'Rien pour l’instant', 'Copiez du texte, un lien, une image ou un fichier : il apparaîtra ici.');
        } else if (query) {
            this._section(`${found.length} résultat${found.length > 1 ? 's' : ''}`);
        }
        let bucket = null;
        for (const item of this._shown) {
            const b = dayBucket(item.createdAt);
            if (!query && b !== bucket) {
                bucket = b;
                this._section(b);
            }
            this._row(item, () => this._app.paste(item), [
                iconButton(item.starred ? 'starred-symbolic' : 'non-starred-symbolic',
                    'Garder (jamais effacé)', () => this._app.toggleStar(item.id)),
                iconButton('view-pin-symbolic', `Épingler dans « ${this._app.activeBoard().name} »`,
                    () => this._app.pin(item)),
                iconButton('list-add-symbolic', 'Ajouter à la pile', () => this._app.pushStack(item)),
                iconButton('edit-delete-symbolic', 'Supprimer', () => this._app.removeItem(item.id)),
            ], {onDelete: () => this._app.removeItem(item.id)});
        }
    }

    _renderBoards(state) {
        const active = this._app.activeBoard();
        const boards = new St.BoxLayout({vertical: true, style_class: 'clipdeck-boards'});
        boards.add_child(new St.Label({text: 'TABLEAUX', style_class: 'clipdeck-section'}));
        for (const board of state.boards) {
            const content = new St.BoxLayout({style_class: 'clipdeck-board-row-content', x_expand: true});
            content.add_child(new St.Icon({icon_name: 'view-pin-symbolic', icon_size: 14}));
            content.add_child(new St.Label({text: board.name, x_expand: true}));
            content.add_child(new St.Label({text: String(board.items.length), style_class: 'clipdeck-board-count'}));
            const b = new St.Button({
                child: content, x_expand: true, x_align: Clutter.ActorAlign.FILL, can_focus: true,
                style_class: `clipdeck-board-row${board.id === active.id ? ' active' : ''}`,
            });
            b.connect('clicked', () => this._app.setActiveBoard(board.id));
            boards.add_child(b);
        }
        const add = new St.Entry({hint_text: '+ Nouveau tableau…', style_class: 'clipdeck-mini-entry', can_focus: true});
        add.clutter_text.connect('activate', () => {
            if (add.text.trim())
                this._app.addBoard(add.text.trim());
        });
        boards.add_child(add);
        this._list.add_child(boards);
        this._section(active.name);

        const actions = new St.BoxLayout({style_class: 'clipdeck-board-actions'});
        const snippet = new St.Entry({
            hint_text: 'Snippet… {{date}} {{time}} {{clipboard}}',
            x_expand: true, style_class: 'clipdeck-mini-entry', can_focus: true,
        });
        snippet.clutter_text.connect('activate', () => {
            if (snippet.text.trim())
                this._app.addSnippet(snippet.text);
        });
        actions.add_child(snippet);
        actions.add_child(iconButton('document-send-symbolic', 'Exporter / partager ce tableau', () => this._app.exportBoard(active)));
        actions.add_child(iconButton('document-open-symbolic', 'Importer les tableaux de Documents/Clipdeck/inbox', () => this._app.importInbox()));
        actions.add_child(iconButton('user-trash-symbolic', 'Supprimer ce tableau', () => this._app.removeBoard(active.id)));
        this._list.add_child(actions);

        const found = search(active.items, this._search.text);
        this._shown = found;
        if (found.length === 0)
            this._empty('view-pin-symbolic', 'Tableau vide', 'Épinglez un élément depuis l’historique, ou écrivez un snippet ci-dessus.');
        for (const item of found) {
            this._row(item, () => this._app.paste(item, {template: true}), [
                iconButton('list-add-symbolic', 'Ajouter à la pile', () => this._app.pushStack(item)),
                iconButton('edit-delete-symbolic', 'Retirer du tableau', () => this._app.unpin(active.id, item.id)),
            ], {onDelete: () => this._app.unpin(active.id, item.id)});
        }
    }

    _renderStack(state) {
        this._toolbar.add_child(new St.Label({
            text: `Coller le suivant : ${this._app.stackShortcut()}`,
            style_class: 'clipdeck-hint', y_align: Clutter.ActorAlign.CENTER,
        }));
        this._toolbar.add_child(textButton('Vider', () => this._app.clearStack()));
        this._shown = state.stack;
        if (state.stack.length === 0) {
            this._empty('view-list-ordered-symbolic', 'Pile vide',
                `Ajoutez des éléments avec « + », puis ${this._app.stackShortcut()} les colle un par un, dans l’ordre.`);
        }
        state.stack.forEach(item => {
            this._row(item, () => this._app.pasteFromStack(item.id), [
                iconButton('edit-delete-symbolic', 'Retirer de la pile', () => this._app.removeFromStack(item.id)),
            ], {onDelete: () => this._app.removeFromStack(item.id)});
        });
    }

    _renderFooter() {
        this._footer.destroy_all_children();
        const paused = this._app.paused;
        this._footer.add_child(textButton(paused ? '▶ Reprendre' : '⏸ Pause (privé)', () => this._app.togglePause()));
        if (this._tab === 'history' && this._app.state.items.length) {
            const label = this._confirmClear ? 'Confirmer : tout effacer ?' : 'Vider l’historique';
            const clear = textButton(label, () => {
                if (this._confirmClear) {
                    this._confirmClear = false;
                    this._app.clearHistory();
                } else {
                    this._confirmClear = true;
                    this.refresh();
                }
            });
            if (this._confirmClear)
                clear.add_style_class_name('danger');
            this._footer.add_child(clear);
        }
        this._footer.add_child(new St.Widget({x_expand: true}));
        this._footer.add_child(iconButton('emblem-system-symbolic', 'Préférences', () => {
            this.menu.close();
            this._app.openPreferences();
        }));
    }

    _empty(icon, title, text) {
        const box = new St.BoxLayout({vertical: true, style_class: 'clipdeck-empty', x_expand: true});
        box.add_child(new St.Icon({icon_name: icon, icon_size: 32, style_class: 'clipdeck-empty-icon',
            x_align: Clutter.ActorAlign.CENTER}));
        box.add_child(new St.Label({text: title, style_class: 'clipdeck-empty-title', x_align: Clutter.ActorAlign.CENTER}));
        const label = new St.Label({text, style_class: 'clipdeck-empty-text', x_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.line_wrap = true;
        label.clutter_text.line_alignment = Pango.Alignment.CENTER;
        box.add_child(label);
        this._list.add_child(box);
    }

    _section(text) {
        this._list.add_child(new St.Label({text: text.toUpperCase(), style_class: 'clipdeck-section'}));
    }

    _activate(item) {
        this.menu.close();
        if (this._tab === 'stack')
            this._app.pasteFromStack(item.id);
        else
            this._app.paste(item, {template: this._tab === 'boards'});
    }

    _onRowKey(main, ev, onDelete) {
        const key = ev.get_key_symbol();
        const i = this._rows.indexOf(main);
        if (key === Clutter.KEY_Down || key === Clutter.KEY_Up) {
            const next = key === Clutter.KEY_Down ? this._rows[i + 1] : this._rows[i - 1];
            (next ?? (key === Clutter.KEY_Up ? this._search : main)).grab_key_focus();
            return Clutter.EVENT_STOP;
        }
        if (key === Clutter.KEY_Delete && onDelete) {
            onDelete();
            GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                (this._rows[i] ?? this._rows[i - 1] ?? this._search).grab_key_focus();
                return GLib.SOURCE_REMOVE;
            });
            return Clutter.EVENT_STOP;
        }
        return this._onShortcut(ev);
    }

    _row(item, onActivate, buttons, {onDelete} = {}) {
        const index = this._rows.length;
        const row = new St.BoxLayout({style_class: 'clipdeck-row', track_hover: true, reactive: true});
        const actions = new St.BoxLayout({style_class: 'clipdeck-row-actions', y_align: Clutter.ActorAlign.CENTER});
        const content = new St.BoxLayout({style_class: 'clipdeck-row-content', x_expand: true});
        if (item.kind === 'image' && item.imagePath) {
            content.add_child(new St.Icon({
                gicon: Gio.FileIcon.new(Gio.File.new_for_path(item.imagePath)),
                icon_size: 36, style_class: 'clipdeck-thumb', y_align: Clutter.ActorAlign.CENTER,
            }));
        } else {
            content.add_child(new St.Bin({
                style_class: `clipdeck-badge kind-${item.kind}`, y_align: Clutter.ActorAlign.CENTER,
                child: new St.Icon({icon_name: KIND_ICONS[item.kind] ?? KIND_ICONS.text, icon_size: 14}),
            }));
        }
        const texts = new St.BoxLayout({vertical: true, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const label = new St.Label({
            text: preview(item).slice(0, 300),
            style_class: item.kind === 'code' ? 'clipdeck-preview mono' : 'clipdeck-preview',
        });
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        texts.add_child(label);
        const meta = [KIND_LABELS[item.kind] ?? '', ago(item.createdAt)];
        if (item.ocrText)
            meta.push('texte lu');
        if (item.starred)
            meta.push('★ gardé');
        texts.add_child(new St.Label({text: meta.join('  ·  '), style_class: 'clipdeck-meta'}));
        content.add_child(texts);
        if (index < DIGITS.length) {
            content.add_child(new St.Label({
                text: `${index + 1}`, style_class: 'clipdeck-num', y_align: Clutter.ActorAlign.CENTER,
            }));
        }
        const main = new St.Button({
            child: content, x_expand: true, x_align: Clutter.ActorAlign.FILL, can_focus: true,
            style_class: 'clipdeck-row-main',
        });
        main.connect('clicked', () => {
            this.menu.close();
            onActivate();
        });
        main.connect('key-press-event', (_a, ev) => this._onRowKey(main, ev, onDelete));
        // Loi de Hick : une seule action visible (coller) ; les autres au survol ou au focus.
        const reveal = () => {
            const on = row.hover || main.has_key_focus() || buttons.some(b => b.has_key_focus());
            actions.opacity = on ? 255 : 0;
        };
        actions.opacity = 0;
        row.connect('notify::hover', reveal);
        [main, ...buttons].forEach(b => {
            b.connect('key-focus-in', reveal);
            b.connect('key-focus-out', reveal);
        });
        main.connect('key-focus-in', () => ensureVisible(this._scroll, row));
        row.add_child(main);
        buttons.forEach(b => actions.add_child(b));
        row.add_child(actions);
        this._list.add_child(row);
        this._rows.push(main);
    }

    _activateFirst() {
        if (this._shown?.[0])
            this._activate(this._shown[0]);
    }
});
