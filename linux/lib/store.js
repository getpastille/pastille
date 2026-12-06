// SPDX-License-Identifier: MIT
// Local storage, in the folder the former Linux app used (~/.local/share/io.github.perloudo.pastille):
// state.json (the history), settings.json and images/, sealed with the history key. Every read and
// write is asynchronous: the shell's main loop never waits for the disk.

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import {compress, expand} from './compress.js';
import {isSealed} from './seal.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async', 'load_contents_finish');
Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');
Gio._promisify(Gio.File.prototype, 'delete_async', 'delete_finish');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async', 'enumerate_children_finish');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async', 'next_files_finish');

export const APP_ID = 'io.github.perloudo.pastille';
export const dataDir = () => GLib.build_filenamev([GLib.get_user_data_dir(), APP_ID]);

const utf8 = new TextDecoder();
const encode = text => new TextEncoder().encode(text);
const isNotFound = e => e instanceof GLib.Error && e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND);

export class Store {
    /**
     * @param {string} dir  the app's data folder
     * @param {import('./seal.js').Sealer} sealer
     * @param {(level: string, message: string) => void} log
     */
    constructor(dir, sealer, log = () => {}) {
        this.dir = dir;
        this.imagesDir = GLib.build_filenamev([dir, 'images']);
        this.sealer = sealer;
        this.log = log;
        /** The images of a history that cannot be sealed: kept in memory, never written in clear. */
        this.unsealedImages = new Map();
        /** A history was set aside this session: its images stay on disk with it, for the day it opens again. */
        this.historySetAside = false;
        GLib.mkdir_with_parents(this.imagesDir, 0o700);
    }

    /**
     * False when there is no key: the history and its images then live in memory only, for this
     * session, and whatever was sealed before stays on disk untouched until the key is back.
     */
    get persists() {
        return this.sealer.hasKey;
    }

    file(name) {
        return Gio.File.new_for_path(GLib.build_filenamev([this.dir, name]));
    }

    async read(file) {
        try {
            const [bytes] = await file.load_contents_async(null);
            return bytes;
        } catch (e) {
            if (isNotFound(e)) return null;
            throw e;
        }
    }

    /** Atomic and private: GIO writes a temporary file, then renames it; only the user may read it. */
    async write(file, bytes) {
        await file.replace_contents_bytes_async(new GLib.Bytes(bytes), null, false,
            Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
    }

    /**
     * The history as JSON; empty when nothing was saved. A file the key cannot open is set aside
     * (state.json.unreadable, then -2, -3…); without a key, a sealed file is left where it is.
     */
    async loadState() {
        const file = this.file('state.json');
        const bytes = await this.read(file);
        if (!bytes) return '';
        if (!this.persists && isSealed(bytes)) return '';
        try {
            return utf8.decode(expand(this.sealer.open(bytes)));
        } catch (e) {
            const aside = this.setAside('state.json');
            this.historySetAside = true;
            this.log('error', `history unreadable (${e.message}), kept aside as ${aside ?? 'nothing'}`);
            return '';
        }
    }

    /** Without a key, the history stays in memory: nothing is written. */
    async saveState(json) {
        JSON.parse(json);
        if (!this.persists) return;
        await this.write(this.file('state.json'), this.sealer.seal(compress(encode(json))));
    }

    /**
     * Moves a file under the first free name `<name>.unreadable`, `<name>.unreadable-2`…, so that
     * one set aside before is never replaced. Returns the new name, or null.
     */
    setAside(name) {
        for (let attempt = 1; attempt < 1000; attempt++) {
            const target = attempt === 1 ? `${name}.unreadable` : `${name}.unreadable-${attempt}`;
            if (this.file(target).query_exists(null)) continue;
            try {
                this.file(name).move(this.file(target), Gio.FileCopyFlags.NONE, null, null);
                return target;
            } catch (e) {
                this.log('error', `${name} not set aside: ${e.message}`);
                return null;
            }
        }
        return null;
    }

    async loadSettings() {
        const bytes = await this.read(this.file('settings.json'));
        return bytes ? utf8.decode(bytes) : '';
    }

    async saveSettings(settings) {
        await this.write(this.file('settings.json'), encode(JSON.stringify(settings, null, 2)));
    }

    /** Only images stored in this folder are read, written to the clipboard or deleted. */
    ownsImage(path) {
        return typeof path === 'string' && GLib.path_get_dirname(path) === this.imagesDir &&
            GLib.path_get_basename(path).endsWith('.png') && !path.includes('/../');
    }

    async readPng(path) {
        if (!this.ownsImage(path)) throw new Error('image path refused');
        const unsealed = this.unsealedImages.get(path);
        if (unsealed) return unsealed;
        const bytes = await this.read(Gio.File.new_for_path(path));
        if (!bytes) throw new Error('image missing');
        return this.sealer.open(bytes);
    }

    /**
     * An image copied as a file, read where it is: null when it is not a regular file of at most
     * `maxBytes`. Its error never names the file, which says what was copied and goes to the log.
     */
    async readCopiedFile(path, maxBytes) {
        if (!GLib.path_is_absolute(path)) return null;
        try {
            const file = Gio.File.new_for_path(path);
            const info = file.query_info('standard::size,standard::type', Gio.FileQueryInfoFlags.NONE, null);
            if (info.get_file_type() !== Gio.FileType.REGULAR || info.get_size() > maxBytes) return null;
            const [bytes] = await file.load_contents_async(null);
            return bytes;
        } catch (e) {
            throw new Error(e instanceof GLib.Error ? `copied file not read (${e.domain}:${e.code})` : 'copied file not read');
        }
    }

    /** Writes a PNG under its hash, sealed; an image already there is kept. */
    async savePng(hash, png) {
        if (!/^[0-9a-f]{16,128}$/.test(hash)) throw new Error('invalid image hash');
        const path = GLib.build_filenamev([this.imagesDir, `${hash}.png`]);
        if (!this.persists) {
            this.unsealedImages.set(path, png);
            return path;
        }
        const file = Gio.File.new_for_path(path);
        if (!file.query_exists(null)) await this.write(file, this.sealer.seal(png));
        return path;
    }

    async imagePaths() {
        const folder = Gio.File.new_for_path(this.imagesDir);
        const out = [];
        const list = await folder.enumerate_children_async('standard::name', Gio.FileQueryInfoFlags.NONE,
            GLib.PRIORITY_DEFAULT, null);
        for (;;) {
            const infos = await list.next_files_async(64, GLib.PRIORITY_DEFAULT, null);
            if (!infos.length) break;
            for (const info of infos) out.push(GLib.build_filenamev([this.imagesDir, info.get_name()]));
        }
        return out;
    }

    /** Deletes the images nothing refers to any more. Returns how many went. */
    async gcImages(keep) {
        const kept = new Set(keep);
        const forgotten = [...this.unsealedImages.keys()].filter(path => !kept.has(path));
        this.unsealedImages = new Map([...this.unsealedImages].filter(([path]) => kept.has(path)));
        let removed = forgotten.length;
        // Without a key the history on disk was never loaded: its sealed images wait for the key.
        if (!this.persists || this.historySetAside) return removed;
        for (const path of await this.imagePaths()) {
            if (kept.has(path)) continue;
            try {
                await Gio.File.new_for_path(path).delete_async(GLib.PRIORITY_DEFAULT, null);
                removed++;
            } catch (e) {
                if (!isNotFound(e)) this.log('warn', `image not deleted: ${e.message}`);
            }
        }
        return removed;
    }

    /** Seals the images an older version left in clear. Returns how many were sealed. */
    async sealExisting() {
        if (!this.sealer.hasKey) return 0;
        let sealed = 0;
        for (const path of await this.imagePaths()) {
            if (!path.endsWith('.png')) continue;
            const file = Gio.File.new_for_path(path);
            const bytes = await this.read(file);
            if (!bytes || isSealed(bytes)) continue;
            await this.write(file, this.sealer.seal(bytes));
            sealed++;
        }
        return sealed;
    }

    /**
     * The copies the former Linux app left waiting in its inbox file, taken once: the extension
     * keeps its own waiting copies in memory, since it runs as long as the session.
     */
    async takeLegacyInbox() {
        const file = this.file('inbox');
        const bytes = await this.read(file);
        if (!bytes) return [];
        // A sealed inbox without the key waits for it, like the history.
        if (!this.persists && isSealed(bytes)) return [];
        let waiting = [];
        try {
            const parsed = JSON.parse(utf8.decode(this.sealer.open(bytes)));
            if (Array.isArray(parsed)) waiting = parsed;
        } catch (e) {
            this.log('warn', `former inbox unreadable (${e.message}), dropped`);
        }
        await file.delete_async(GLib.PRIORITY_DEFAULT, null).catch(() => {});
        return waiting;
    }
}
