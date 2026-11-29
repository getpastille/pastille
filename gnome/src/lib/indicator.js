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
const ICON = 18;
const DIGITS = [Clutter.KEY_1, Clutter.KEY_2, Clutter.KEY_3, Clutter.KEY_4, Clutter.KEY_5,
    Clutter.KEY_6, Clutter.KEY_7, Clutter.KEY_8, Clutter.KEY_9];
const KIND_ICONS = {
    text: 'format-justify-left-symbolic',
    link: 'insert-link-symbolic',
    code: 'utilities-terminal-symbolic',
    image: 'image-x-generic-symbolic',
    file: 'folder-documents-symbolic',
};
const HINT_IDLE = [
    '↵ coller  ·  Ctrl+1…9 coller la ligne  ·  Ctrl+Tab onglet  ·  Ctrl+F rechercher',
    'Ctrl+A tout sélectionner  ·  Espace ou Ctrl+clic sélectionner  ·  Maj+↑↓ étendre',
    'Suppr effacer  ·  Ctrl+S garder  ·  Ctrl+T épingler  ·  Ctrl+E pile  ·  Ctrl+C copier',
].join('\n');
const KIND_LABELS = {text: 'Texte', link: 'Lien', code: 'Code', image: 'Image', file: 'Fichiers'};
const TABS = ['history', 'boards', 'stack'];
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
        style_class: 'pastille-icon-btn', can_focus: true, accessible_name: tip,
        child: new St.Icon({icon_name: icon, icon_size: ICON}),
    });
    b.connect('clicked', () => onClick());
    return b;
};

const textButton = (label, onClick, active = false) => {
    const b = new St.Button({
        label, can_focus: true,
        style_class: `pastille-chip${active ? ' active' : ''}`,
    });
    b.connect('clicked', () => onClick());
    return b;
};

export const Indicator = GObject.registerClass(
class PastilleIndicator extends PanelMenu.Button {
    _init(app) {
        super._init(0.5, 'Pastille');
        this._app = app;
        this._tab = 'history';
        this._filter = 'all';
        this._selected = new Set();

        this._gicon = Gio.icon_new_for_string(`${app.path}/icons/pastille-symbolic.svg`);
        this._icon = new St.Icon({gicon: this._gicon, style_class: 'system-status-icon'});
        this.add_child(this._icon);

        this.menu.box.add_style_class_name('pastille-menu');
        const root = new St.BoxLayout({vertical: true, style_class: 'pastille-root'});
        this.menu.box.add_child(root);

        const header = new St.BoxLayout({style_class: 'pastille-header'});
        header.add_child(new St.Icon({gicon: this._gicon, icon_size: 28, style_class: 'pastille-logo'}));
        const titles = new St.BoxLayout({vertical: true, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        titles.add_child(new St.Label({text: 'Pastille', style_class: 'pastille-title'}));
        this._subtitle = new St.Label({text: '', style_class: 'pastille-subtitle'});
        titles.add_child(this._subtitle);
        header.add_child(titles);
        this._kbdHint = new St.Label({text: '', style_class: 'pastille-kbd', y_align: Clutter.ActorAlign.CENTER});
        header.add_child(this._kbdHint);
        root.add_child(header);

        this._search = new St.Entry({
            hint_text: 'Rechercher… (texte, images, liens, fichiers)',
            can_focus: true, style_class: 'pastille-search',
            primary_icon: new St.Icon({icon_name: 'edit-find-symbolic', style_class: 'pastille-search-icon'}),
        });
        this._search.clutter_text.connect('text-changed', () => {
            this._selected.clear();
            this._queueRefresh();
        });
        this._search.clutter_text.connect('activate', () => this._activateFirst());
        this._search.clutter_text.connect('key-press-event', (_a, ev) => {
            if (ev.get_key_symbol() === Clutter.KEY_Down) {
                this._rows[0]?.grab_key_focus();
                return Clutter.EVENT_STOP;
            }
            return this._onKey(ev, null);
        });
        root.add_child(this._search);

        this._tabs = new St.BoxLayout({style_class: 'pastille-tabs', x_expand: true});
        root.add_child(this._tabs);
        this._toolbar = new St.BoxLayout({style_class: 'pastille-toolbar'});
        root.add_child(this._toolbar);

        this._list = new St.BoxLayout({vertical: true, style_class: 'pastille-list'});
        this._scroll = new St.ScrollView({
            style_class: 'pastille-scroll', overlay_scrollbars: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC,
            child: this._list,
        });
        root.add_child(this._scroll);

        this._keys = new St.Label({style_class: 'pastille-keys', x_align: Clutter.ActorAlign.CENTER});
        this._keys.clutter_text.line_wrap = true;
        this._keys.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        this._keys.clutter_text.line_alignment = Pango.Alignment.CENTER;
        root.add_child(this._keys);
        this._footer = new St.BoxLayout({style_class: 'pastille-footer'});
        root.add_child(this._footer);

        // Le PopupMenuManager ferme le menu sur Échap en phase de capture ;
        // ce gestionnaire, connecté avant lui, annule d'abord la sélection.
        this.menu.actor.connect('captured-event', (_a, ev) => {
            if (ev.type() !== Clutter.EventType.KEY_PRESS || ev.get_key_symbol() !== Clutter.KEY_Escape
                || this._selected.size === 0)
                return Clutter.EVENT_PROPAGATE;
            this._selected.clear();
            this._paintSelection();
            return Clutter.EVENT_STOP;
        });
        this.menu.connect('open-state-changed', (_m, open) => {
            if (!open) {
                this._confirmClear = false;
                this._selected.clear();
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

    /** Actions possibles selon l'onglet ; chacune reçoit une liste d'éléments. */
    _ops() {
        const app = this._app;
        const ids = items => items.map(i => i.id);
        if (this._tab === 'history') {
            return {
                remove: items => app.removeItems(ids(items)),
                star: items => app.toggleStar(items),
                pin: items => app.pin(items),
                stack: items => app.pushStack(items),
            };
        }
        if (this._tab === 'boards') {
            const board = app.activeBoard();
            return {remove: items => app.unpin(board.id, ids(items)), stack: items => app.pushStack(items)};
        }
        return {remove: items => app.removeFromStack(ids(items))};
    }

    /** La sélection si elle existe, sinon l'élément qui a le focus. */
    _targets(item) {
        const selected = (this._shown ?? []).filter(i => this._selected.has(i.id));
        if (selected.length)
            return selected;
        return item ? [item] : [];
    }

    _run(op, item) {
        const fn = this._ops()[op];
        const items = this._targets(item);
        if (!fn || items.length === 0)
            return Clutter.EVENT_PROPAGATE;
        const index = item ? this._shown.indexOf(item) : 0;
        if (op === 'remove')
            this._selected.clear();
        fn(items);
        this._refocus(index);
        return Clutter.EVENT_STOP;
    }

    /** Après un rafraîchissement, remet le focus sur la ligne de même rang. */
    _refocus(index) {
        GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            if (this.menu.isOpen)
                (this._rows[index] ?? this._rows[index - 1] ?? this._search).grab_key_focus();
            return GLib.SOURCE_REMOVE;
        });
    }

    _toggleSelected(item) {
        if (this._selected.has(item.id))
            this._selected.delete(item.id);
        else
            this._selected.add(item.id);
        this._paintSelection();
    }

    _selectAll() {
        if (!this._shown?.length)
            return Clutter.EVENT_PROPAGATE;
        const all = this._shown.every(i => this._selected.has(i.id));
        this._selected = all ? new Set() : new Set(this._shown.map(i => i.id));
        this._paintSelection();
        if (this._search.has_key_focus())
            this._rows[0]?.grab_key_focus();
        return Clutter.EVENT_STOP;
    }

    _paintSelection() {
        this._rows.forEach((main, i) => {
            if (this._selected.has(this._shown[i]?.id))
                main.add_style_class_name('selected');
            else
                main.remove_style_class_name('selected');
        });
        this._updateKeys();
    }

    _cycleTab(step) {
        const i = TABS.indexOf(this._tab);
        this._setTab(TABS[(i + step + TABS.length) % TABS.length]);
        return Clutter.EVENT_STOP;
    }

    /**
     * Raccourcis communs au champ de recherche (item = null) et aux lignes.
     * Dans la recherche, les touches d'édition (⌫, Suppr, Ctrl+C…) restent au texte
     * tant que rien n'est sélectionné.
     */
    _onKey(ev, item) {
        const key = ev.get_key_symbol();
        const mods = ev.get_state();
        const ctrl = mods & Clutter.ModifierType.CONTROL_MASK;
        const n = DIGITS.indexOf(key);
        if (ctrl && n >= 0 && this._shown?.[n]) {
            this._activate(this._shown[n]);
            return Clutter.EVENT_STOP;
        }
        if (ctrl && (key === Clutter.KEY_Tab || key === Clutter.KEY_ISO_Left_Tab))
            return this._cycleTab(mods & Clutter.ModifierType.SHIFT_MASK ? -1 : 1);
        if (ctrl && key === Clutter.KEY_Page_Down)
            return this._cycleTab(1);
        if (ctrl && key === Clutter.KEY_Page_Up)
            return this._cycleTab(-1);
        if (ctrl && (key === Clutter.KEY_f || key === Clutter.KEY_F)) {
            this._search.grab_key_focus();
            return Clutter.EVENT_STOP;
        }
        if (ctrl && (key === Clutter.KEY_a || key === Clutter.KEY_A))
            return this._selectAll();
        const acting = item || this._selected.size;
        if (!acting)
            return Clutter.EVENT_PROPAGATE;
        // ⌫ et Suppr seulement depuis la liste : dans la recherche, ils éditent le texte.
        const eraseKey = key === Clutter.KEY_Delete || key === Clutter.KEY_BackSpace;
        if ((eraseKey && item) || (ctrl && key === Clutter.KEY_d))
            return this._run('remove', item);
        if (ctrl && key === Clutter.KEY_s)
            return this._run('star', item);
        if (ctrl && key === Clutter.KEY_t)
            return this._run('pin', item);
        if (ctrl && key === Clutter.KEY_e)
            return this._run('stack', item);
        if (ctrl && key === Clutter.KEY_c && item) {
            this._app.copy(item);
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    setPaused(paused) {
        if (paused)
            this._icon.add_style_class_name('pastille-paused');
        else
            this._icon.remove_style_class_name('pastille-paused');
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
        const shown = new Set((this._shown ?? []).map(i => i.id));
        this._selected = new Set([...this._selected].filter(id => shown.has(id)));
        this._paintSelection();
    }

    _updateKeys() {
        const n = this._selected.size;
        if (n) {
            const ops = this._ops();
            const parts = [`${n} sélectionné${n > 1 ? 's' : ''}`, 'Suppr supprimer'];
            if (ops.star)
                parts.push('Ctrl+S garder');
            if (ops.pin)
                parts.push('Ctrl+T épingler');
            if (ops.stack)
                parts.push('Ctrl+E empiler');
            parts.push('Échap annuler');
            this._keys.text = parts.join('  ·  ');
            this._keys.add_style_class_name('active');
        } else {
            this._keys.text = this._shown?.length ? HINT_IDLE : '';
            this._keys.remove_style_class_name('active');
        }
    }

    _setTab(tab) {
        this._tab = tab;
        this._selected.clear();
        this.refresh();
        // Les lignes viennent d'être détruites : sans cela le focus est perdu.
        this._search.grab_key_focus();
    }

    _renderTabs(state) {
        this._tabs.destroy_all_children();
        const tab = (label, key) => {
            const b = new St.Button({
                label, x_expand: true, can_focus: true,
                style_class: `pastille-tab${this._tab === key ? ' active' : ''}`,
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
            this._row(item, [
                iconButton(item.starred ? 'starred-symbolic' : 'non-starred-symbolic',
                    'Garder, jamais effacé (Ctrl+S)', () => this._run('star', item)),
                iconButton('view-pin-symbolic', `Épingler dans « ${this._app.activeBoard().name} » (Ctrl+T)`,
                    () => this._run('pin', item)),
                iconButton('list-add-symbolic', 'Ajouter à la pile (Ctrl+E)', () => this._run('stack', item)),
                iconButton('edit-delete-symbolic', 'Supprimer (Suppr)', () => this._run('remove', item)),
            ]);
        }
    }

    _renderBoards(state) {
        const active = this._app.activeBoard();
        const boards = new St.BoxLayout({vertical: true, style_class: 'pastille-boards'});
        boards.add_child(new St.Label({text: 'TABLEAUX', style_class: 'pastille-section'}));
        for (const board of state.boards) {
            const content = new St.BoxLayout({style_class: 'pastille-board-row-content', x_expand: true});
            content.add_child(new St.Icon({icon_name: 'view-pin-symbolic', icon_size: ICON}));
            content.add_child(new St.Label({text: board.name, x_expand: true}));
            content.add_child(new St.Label({text: String(board.items.length), style_class: 'pastille-board-count'}));
            const b = new St.Button({
                child: content, x_expand: true, x_align: Clutter.ActorAlign.FILL, can_focus: true,
                style_class: `pastille-board-row${board.id === active.id ? ' active' : ''}`,
            });
            b.connect('clicked', () => this._app.setActiveBoard(board.id));
            boards.add_child(b);
        }
        const add = new St.Entry({hint_text: '+ Nouveau tableau…', style_class: 'pastille-mini-entry', can_focus: true});
        add.clutter_text.connect('activate', () => {
            if (add.text.trim())
                this._app.addBoard(add.text.trim());
        });
        boards.add_child(add);
        this._list.add_child(boards);
        this._section(active.name);

        const actions = new St.BoxLayout({style_class: 'pastille-board-actions'});
        const snippet = new St.Entry({
            hint_text: 'Snippet… {{date}} {{time}} {{clipboard}}',
            x_expand: true, style_class: 'pastille-mini-entry', can_focus: true,
        });
        snippet.clutter_text.connect('activate', () => {
            if (snippet.text.trim())
                this._app.addSnippet(snippet.text);
        });
        actions.add_child(snippet);
        actions.add_child(iconButton('document-send-symbolic', 'Exporter / partager ce tableau', () => this._app.exportBoard(active)));
        actions.add_child(iconButton('document-open-symbolic', 'Importer les tableaux de Documents/Pastille/inbox', () => this._app.importInbox()));
        actions.add_child(iconButton('user-trash-symbolic', 'Supprimer ce tableau', () => this._app.removeBoard(active.id)));
        this._list.add_child(actions);

        const found = search(active.items, this._search.text);
        this._shown = found;
        if (found.length === 0)
            this._empty('view-pin-symbolic', 'Tableau vide', 'Épinglez un élément depuis l’historique, ou écrivez un snippet ci-dessus.');
        for (const item of found) {
            this._row(item, [
                iconButton('list-add-symbolic', 'Ajouter à la pile (Ctrl+E)', () => this._run('stack', item)),
                iconButton('edit-delete-symbolic', 'Retirer du tableau (Suppr)', () => this._run('remove', item)),
            ]);
        }
    }

    _renderStack(state) {
        this._toolbar.add_child(new St.Label({
            text: `Coller le suivant : ${this._app.stackShortcut()}`,
            style_class: 'pastille-hint', y_align: Clutter.ActorAlign.CENTER,
        }));
        this._toolbar.add_child(textButton('Vider', () => this._app.clearStack()));
        this._shown = state.stack;
        if (state.stack.length === 0) {
            this._empty('view-list-ordered-symbolic', 'Pile vide',
                `Ajoutez des éléments avec « + », puis ${this._app.stackShortcut()} les colle un par un, dans l’ordre.`);
        }
        state.stack.forEach(item => {
            this._row(item, [
                iconButton('edit-delete-symbolic', 'Retirer de la pile (Suppr)', () => this._run('remove', item)),
            ]);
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
        const box = new St.BoxLayout({vertical: true, style_class: 'pastille-empty', x_expand: true});
        box.add_child(new St.Icon({icon_name: icon, icon_size: 48, style_class: 'pastille-empty-icon',
            x_align: Clutter.ActorAlign.CENTER}));
        box.add_child(new St.Label({text: title, style_class: 'pastille-empty-title', x_align: Clutter.ActorAlign.CENTER}));
        const label = new St.Label({text, style_class: 'pastille-empty-text', x_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.line_wrap = true;
        label.clutter_text.line_alignment = Pango.Alignment.CENTER;
        box.add_child(label);
        this._list.add_child(box);
    }

    _section(text) {
        this._list.add_child(new St.Label({text: text.toUpperCase(), style_class: 'pastille-section'}));
    }

    _activate(item) {
        this.menu.close();
        if (this._tab === 'stack')
            this._app.pasteFromStack(item.id);
        else
            this._app.paste(item, {template: this._tab === 'boards'});
    }

    _onRowKey(main, item, ev) {
        const key = ev.get_key_symbol();
        const mods = ev.get_state();
        const i = this._rows.indexOf(main);
        if (key === Clutter.KEY_Down || key === Clutter.KEY_Up) {
            const next = key === Clutter.KEY_Down ? this._rows[i + 1] : this._rows[i - 1];
            if (mods & Clutter.ModifierType.SHIFT_MASK && next) {
                this._selected.add(item.id);
                this._selected.add(this._shown[this._rows.indexOf(next)].id);
                this._paintSelection();
            }
            (next ?? (key === Clutter.KEY_Up ? this._search : main)).grab_key_focus();
            return Clutter.EVENT_STOP;
        }
        if (key === Clutter.KEY_space) {
            this._toggleSelected(item);
            return Clutter.EVENT_STOP;
        }
        const handled = this._onKey(ev, item);
        if (handled === Clutter.EVENT_STOP)
            return handled;
        // Taper une lettre depuis la liste reprend la recherche.
        const ch = ev.get_key_unicode();
        const typing = ch && ch >= ' ' && ch !== '\x7f'
            && !(mods & (Clutter.ModifierType.CONTROL_MASK | Clutter.ModifierType.MOD1_MASK));
        if (typing) {
            this._search.grab_key_focus();
            this._search.clutter_text.insert_text(ch, -1);
            return Clutter.EVENT_STOP;
        }
        return Clutter.EVENT_PROPAGATE;
    }

    _row(item, buttons) {
        const index = this._rows.length;
        const row = new St.BoxLayout({style_class: 'pastille-row', track_hover: true, reactive: true});
        const actions = new St.BoxLayout({style_class: 'pastille-row-actions', y_align: Clutter.ActorAlign.CENTER});
        const content = new St.BoxLayout({style_class: 'pastille-row-content', x_expand: true});
        if (item.kind === 'image' && item.imagePath) {
            content.add_child(new St.Icon({
                gicon: Gio.FileIcon.new(Gio.File.new_for_path(item.imagePath)),
                icon_size: 48, style_class: 'pastille-thumb', y_align: Clutter.ActorAlign.CENTER,
            }));
        } else {
            content.add_child(new St.Bin({
                style_class: `pastille-badge kind-${item.kind}`, y_align: Clutter.ActorAlign.CENTER,
                child: new St.Icon({icon_name: KIND_ICONS[item.kind] ?? KIND_ICONS.text, icon_size: 20}),
            }));
        }
        const texts = new St.BoxLayout({vertical: true, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const label = new St.Label({
            text: preview(item).slice(0, 300),
            style_class: item.kind === 'code' ? 'pastille-preview mono' : 'pastille-preview',
        });
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        texts.add_child(label);
        const meta = [KIND_LABELS[item.kind] ?? '', ago(item.createdAt)];
        if (item.ocrText)
            meta.push('texte lu');
        if (item.starred)
            meta.push('★ gardé');
        texts.add_child(new St.Label({text: meta.join('  ·  '), style_class: 'pastille-meta'}));
        content.add_child(texts);
        if (index < DIGITS.length) {
            content.add_child(new St.Label({
                text: `Ctrl+${index + 1}`, style_class: 'pastille-num', y_align: Clutter.ActorAlign.CENTER,
            }));
        }
        const main = new St.Button({
            child: content, x_expand: true, x_align: Clutter.ActorAlign.FILL, can_focus: true,
            style_class: 'pastille-row-main',
        });
        main.connect('clicked', () => {
            const mods = global.get_pointer()[2];
            if (mods & Clutter.ModifierType.CONTROL_MASK)
                this._toggleSelected(item);
            else
                this._activate(item);
        });
        main.connect('key-press-event', (_a, ev) => this._onRowKey(main, item, ev));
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
