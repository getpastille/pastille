// SPDX-License-Identifier: MIT
// Where each row of the list stands, from the number of rows and the places of the section titles
// alone: the list is laid out, scrolled and filled without any row being built. No widget here.

export const ROW_HEIGHT = 40;
export const SECTION_HEIGHT = 26;
/** Rows drawn above and below the visible ones, so a quick scroll shows no blank. */
const OVERSCAN = 6;

export class RowGeometry {
    /**
     * @param {number} count  rows in the whole list
     * @param {number[]} sections  the rows that are section titles, in order
     */
    constructor(count = 0, sections = []) {
        this.count = count;
        this.sections = sections;
        this._isSection = new Set(sections);
    }

    /** Section titles before row `row`. */
    sectionsBefore(row) {
        let lo = 0;
        let hi = this.sections.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (this.sections[mid] < row) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    isSection(row) {
        return this._isSection.has(row);
    }

    heightOf(row) {
        return this.isSection(row) ? SECTION_HEIGHT : ROW_HEIGHT;
    }

    /** Where row `row` starts; `top(count)` is the list's height. */
    top(row) {
        return row * ROW_HEIGHT + this.sectionsBefore(row) * (SECTION_HEIGHT - ROW_HEIGHT);
    }

    get height() {
        return this.top(this.count);
    }

    /** The rows that cross [from, to), with a few more around them, as [first, end). */
    visibleRange(from, to) {
        let lo = 0;
        let hi = this.count;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (this.top(mid) + this.heightOf(mid) <= from) lo = mid + 1;
            else hi = mid;
        }
        let end = lo;
        while (end < this.count && this.top(end) < to) end++;
        return [Math.max(0, lo - OVERSCAN), Math.min(this.count, end + OVERSCAN)];
    }
}
