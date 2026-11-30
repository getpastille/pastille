// SPDX-License-Identifier: MIT
// The list of copies: only the rows on screen exist, so a history of thousands opens and scrolls
// as fast as one of ten. Rows are drawn from the palette's view (ViewRow), as RowViews.swift does.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

export const ROW_HEIGHT = 40;
export const SECTION_HEIGHT = 26;
/** Rows drawn above and below the visible ones, so a quick scroll shows no blank. */
const OVERSCAN = 6;

const GLYPHS = {link: 'insert-link-symbolic', code: 'utilities-terminal-symbolic', image: 'image-x-generic-symbolic',
    file: 'text-x-generic-symbolic', text: 'format-justify-left-symbolic'};

/** Where each row starts, and the list's height. */
export function layout(rows) {
    const tops = new Array(rows.length);
    let y = 0;
    rows.forEach((row, i) => {
        tops[i] = y;
        y += row.type === 'section' ? SECTION_HEIGHT : ROW_HEIGHT;
    });
    return {tops, height: y};
}

/** The rows that cross [from, to), as indexes into `rows`. */
export function visibleRange(tops, rows, from, to) {
    let lo = 0;
    let hi = rows.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        const bottom = tops[mid] + (rows[mid].type === 'section' ? SECTION_HEIGHT : ROW_HEIGHT);
        if (bottom <= from) lo = mid + 1;
        else hi = mid;
    }
    let end = lo;
    while (end < rows.length && tops[end] < to) end++;
    return [Math.max(0, lo - OVERSCAN), Math.min(rows.length, end + OVERSCAN)];
}

export const RowList = GObject.registerClass(
class PastilleRowList extends St.ScrollView {
    /**
     * @param {object} hooks
     * @param {(index: number) => void} hooks.onHover
     * @param {(index: number, shift: boolean, ctrl: boolean) => void} hooks.onClick
     * @param {(path: string, size: number) => Gio.Icon|null} hooks.thumbnail  null while it loads
     */
    _init(hooks) {
        super._init({style_class: 'pastille-list', x_expand: true, y_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC});
        this._hooks = hooks;
        this._rows = [];
        this._tops = [];
        // Only the rows on screen exist, between two spacers that stand for the others: a
        // vertical box gives every row the list's width.
        this._canvas = new St.BoxLayout({vertical: true, x_expand: true});
        this._above = new St.Widget({x_expand: true});
        this._below = new St.Widget({x_expand: true});
        this._canvas.add_child(this._above);
        this._canvas.add_child(this._below);
        this._height = 0;
        this._range = [0, 0];
        this.set_child(this._canvas);
        this._lastPointer = null;
        this.vadjustment.connect('notify::value', () => this._fill(false));
        this.vadjustment.connect('notify::page-size', () => this._fill(false));
    }

    /** Shows these rows; `follow` scrolls to keep the focused one in sight (a key moved it). */
    show(rows, follow) {
        this._rows = rows;
        const {tops, height} = layout(rows);
        this._tops = tops;
        this._height = height;
        if (follow) this._follow();
        this._fill(true);
    }

    /** The focused row's image, if it has one. */
    focusedImage() {
        return this._rows.find(r => r.type === 'item' && r.focused)?.imagePath ?? null;
    }

    _follow() {
        const i = this._rows.findIndex(r => r.type === 'item' && r.focused);
        if (i < 0) return;
        const adj = this.vadjustment;
        const top = this._tops[i];
        const bottom = top + ROW_HEIGHT;
        // The section title above the first row stays in sight with it.
        const above = i > 0 && this._rows[i - 1].type === 'section' ? SECTION_HEIGHT : 0;
        if (top - above < adj.value) adj.value = Math.max(0, top - above);
        else if (bottom > adj.value + adj.page_size) adj.value = bottom - adj.page_size;
    }

    /** Draws the rows in sight; `again` redraws them even if the same ones are in sight. */
    _fill(again) {
        const adj = this.vadjustment;
        const page = adj.page_size || this.height || 400;
        const [from, to] = visibleRange(this._tops, this._rows, adj.value, adj.value + page);
        if (!again && from === this._range[0] && to === this._range[1]) return;
        this._range = [from, to];
        for (const child of this._canvas.get_children()) {
            if (child !== this._above && child !== this._below) child.destroy();
        }
        const rowHeight = i => this._rows[i].type === 'section' ? SECTION_HEIGHT : ROW_HEIGHT;
        const top = from < this._rows.length ? this._tops[from] ?? 0 : this._height;
        const bottom = to > 0 ? this._tops[to - 1] + rowHeight(to - 1) : 0;
        this._above.set_height(top);
        this._below.set_height(Math.max(0, this._height - Math.max(bottom, top)));
        for (let i = from; i < to; i++) {
            const row = this._rows[i];
            this._canvas.insert_child_below(row.type === 'section' ? this._section(row) : this._item(row), this._below);
        }
    }

    _section(row) {
        return new St.Label({style_class: 'pastille-section', text: row.title, height: SECTION_HEIGHT,
            x_expand: true, y_align: Clutter.ActorAlign.END});
    }

    _glyph(row) {
        if (row.imagePath) {
            const gicon = this._hooks.thumbnail(row.imagePath, 28);
            if (gicon) return new St.Icon({style_class: 'pastille-thumb', gicon, icon_size: 28});
        }
        if (row.swatch) {
            const swatch = new St.Widget({style_class: 'pastille-swatch', width: 18, height: 18,
                y_align: Clutter.ActorAlign.CENTER});
            swatch.set_style(`background-color: ${row.swatch};`);
            return swatch;
        }
        return new St.Icon({style_class: 'pastille-glyph', icon_name: GLYPHS[row.kind] ?? GLYPHS.text, icon_size: 16,
            y_align: Clutter.ActorAlign.CENTER});
    }

    _item(row) {
        const classes = ['pastille-row'];
        if (row.focused) classes.push('focused');
        if (row.marked) classes.push('marked');
        const box = new St.BoxLayout({style_class: 'pastille-row-box', x_expand: true});
        const glyphBox = new St.Bin({style_class: 'pastille-glyph-box', child: this._glyph(row),
            y_align: Clutter.ActorAlign.CENTER});
        const texts = new St.BoxLayout({vertical: true, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const title = new St.Label({style_class: row.mono ? 'pastille-title mono' : 'pastille-title', text: row.title});
        title.clutter_text.ellipsize = 3; // Pango.EllipsizeMode.END
        texts.add_child(title);
        if (row.detail) {
            const detail = new St.Label({style_class: 'pastille-detail', text: row.detail});
            detail.clutter_text.ellipsize = 3;
            texts.add_child(detail);
        }
        box.add_child(glyphBox);
        box.add_child(texts);
        if (row.number) {
            box.add_child(new St.Label({style_class: 'pastille-number', text: row.number,
                y_align: Clutter.ActorAlign.CENTER}));
        }
        const button = new St.Button({style_class: classes.join(' '), child: box, height: ROW_HEIGHT,
            x_expand: true, reactive: true, can_focus: false, track_hover: true});
        button.connect('enter-event', () => {
            // A row drawn under a pointer that did not move is not pointed at: the list must not
            // follow rows that slide under a still pointer.
            const [x, y] = global.get_pointer();
            const moved = !this._lastPointer || this._lastPointer[0] !== x || this._lastPointer[1] !== y;
            this._lastPointer = [x, y];
            if (moved) this._hooks.onHover(row.index);
            return Clutter.EVENT_PROPAGATE;
        });
        button.connect('motion-event', () => {
            const [x, y] = global.get_pointer();
            if (this._lastPointer && this._lastPointer[0] === x && this._lastPointer[1] === y) return Clutter.EVENT_PROPAGATE;
            this._lastPointer = [x, y];
            if (!row.focused) this._hooks.onHover(row.index);
            return Clutter.EVENT_PROPAGATE;
        });
        button.connect('button-release-event', (_actor, event) => {
            const state = event.get_state();
            this._hooks.onClick(row.index, Boolean(state & Clutter.ModifierType.SHIFT_MASK),
                Boolean(state & Clutter.ModifierType.CONTROL_MASK));
            return Clutter.EVENT_STOP;
        });
        return button;
    }
});
