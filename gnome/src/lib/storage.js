// Persistance locale : ~/.local/share/pastille/{state.json,images/}.
// Rien ne quitte la machine.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {loadState, referencedImages, exportBoard} from './core/model.js';

const SAVE_DELAY_MS = 400;
/** Le premier nom de l'extension, dont les dossiers sont repris une fois. */
const LEGACY_NAME = 'clipdeck';

const exists = path => GLib.file_test(path, GLib.FileTest.EXISTS);

/** Renomme `legacy` en `dir`, une seule fois : jamais quand `dir` existe déjà. Vrai s'il a été repris. */
function adopt(legacy, dir) {
    if (!exists(legacy) || exists(dir))
        return false;
    try {
        Gio.File.new_for_path(legacy).move(Gio.File.new_for_path(dir), Gio.FileCopyFlags.NONE, null, null);
        return true;
    } catch (e) {
        logError(e, `Pastille: reprise de ${legacy}`);
        return false;
    }
}

/**
 * L'historique nomme ses images par leur chemin complet : après la reprise, les chemins de
 * l'ancien dossier pointent dans le nouveau. Sans cela, le ménage des images les effacerait.
 */
function rehomeImages(dir, legacy) {
    const path = GLib.build_filenamev([dir, 'state.json']);
    if (!exists(path))
        return;
    try {
        const [, bytes] = GLib.file_get_contents(path);
        const oldImages = `${GLib.build_filenamev([legacy, 'images'])}/`;
        const newImages = `${GLib.build_filenamev([dir, 'images'])}/`;
        const text = new TextDecoder().decode(bytes).split(oldImages).join(newImages);
        GLib.file_set_contents(path, text);
    } catch (e) {
        logError(e, 'Pastille: chemins des images repris');
    }
}

export class Storage {
    constructor() {
        this.dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'pastille']);
        const legacy = GLib.build_filenamev([GLib.get_user_data_dir(), LEGACY_NAME]);
        if (adopt(legacy, this.dir))
            rehomeImages(this.dir, legacy);
        this.imagesDir = GLib.build_filenamev([this.dir, 'images']);
        GLib.mkdir_with_parents(this.imagesDir, 0o700);
        this._file = Gio.File.new_for_path(GLib.build_filenamev([this.dir, 'state.json']));
        this._saveId = 0;
        this._pending = null;
    }

    load() {
        try {
            const [ok, bytes] = this._file.load_contents(null);
            return loadState(ok ? new TextDecoder().decode(bytes) : '');
        } catch {
            return loadState('');
        }
    }

    /** Sauvegarde différée (regroupe les rafales de copies). */
    save(state) {
        this._pending = state;
        if (this._saveId)
            return;
        this._saveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SAVE_DELAY_MS, () => {
            this._saveId = 0;
            this.flush();
            return GLib.SOURCE_REMOVE;
        });
    }

    flush() {
        if (!this._pending)
            return;
        const state = this._pending;
        this._pending = null;
        try {
            const data = new TextEncoder().encode(JSON.stringify(state));
            this._file.replace_contents(data, null, false,
                Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
        } catch (e) {
            logError(e, 'Pastille: échec de sauvegarde');
        }
        this._collectImages(state);
    }

    destroy() {
        if (this._saveId) {
            GLib.source_remove(this._saveId);
            this._saveId = 0;
        }
        this.flush();
    }

    /** Écrit une image PNG nommée par son hash ; renvoie le chemin. */
    writeImage(hash, bytes) {
        const path = GLib.build_filenamev([this.imagesDir, `${hash}.png`]);
        if (!GLib.file_test(path, GLib.FileTest.EXISTS))
            GLib.file_set_contents(path, bytes);
        return path;
    }

    readImage(path) {
        const [ok, data] = GLib.file_get_contents(path);
        return ok ? data : null;
    }

    _collectImages(state) {
        const used = referencedImages(state);
        try {
            const dir = Gio.File.new_for_path(this.imagesDir);
            const en = dir.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
            let info;
            while ((info = en.next_file(null))) {
                const child = dir.get_child(info.get_name());
                if (!used.has(child.get_path()))
                    child.delete(null);
            }
            en.close(null);
        } catch (e) {
            logError(e, 'Pastille: ménage des images');
        }
    }

    // --- Partage de tableaux (fichiers JSON, images embarquées en base64) ---

    shareDir() {
        const docs = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS) ??
            GLib.get_home_dir();
        const dir = GLib.build_filenamev([docs, 'Pastille']);
        adopt(GLib.build_filenamev([docs, 'Clipdeck']), dir);
        GLib.mkdir_with_parents(GLib.build_filenamev([dir, 'inbox', 'importés']), 0o755);
        return dir;
    }

    exportBoardToFile(board) {
        const data = exportBoard(board);
        data.items = data.items.map((item, idx) => {
            const path = board.items[idx].imagePath;
            const img = path ? this.readImage(path) : null;
            return img ? {...item, imageBase64: GLib.base64_encode(img)} : item;
        });
        const safe = board.name.replace(/[^\p{L}\p{N} _-]/gu, '_').trim() || 'tableau';
        const path = GLib.build_filenamev([this.shareDir(), `${safe}.pastille.json`]);
        GLib.file_set_contents(path, JSON.stringify(data, null, 2));
        return path;
    }

    /** Lit les fichiers de inbox/ ; renvoie [{name, data}] et les range dans importés/. */
    takeInbox() {
        const inbox = Gio.File.new_for_path(GLib.build_filenamev([this.shareDir(), 'inbox']));
        const done = inbox.get_child('importés');
        const found = [];
        const en = inbox.enumerate_children('standard::name,standard::type',
            Gio.FileQueryInfoFlags.NONE, null);
        let info;
        while ((info = en.next_file(null))) {
            const name = info.get_name();
            if (info.get_file_type() !== Gio.FileType.REGULAR || !name.endsWith('.json'))
                continue;
            const file = inbox.get_child(name);
            try {
                const [, bytes] = file.load_contents(null);
                found.push({name, data: JSON.parse(new TextDecoder().decode(bytes))});
            } catch (e) {
                found.push({name, error: e.message});
            }
            file.move(done.get_child(name), Gio.FileCopyFlags.OVERWRITE, null, null);
        }
        en.close(null);
        return found;
    }

    /** Ré-écrit les images embarquées d'un tableau importé, sans les garder en base64. */
    materializeImages(data) {
        const items = (Array.isArray(data.items) ? data.items : []).map(raw => {
            // Un fichier importé ne doit jamais désigner un chemin local.
            const {imagePath: _untrusted, ...item} = raw ?? {};
            if (typeof item.imageBase64 !== 'string')
                return item;
            const {imageBase64, ...rest} = item;
            const bytes = GLib.base64_decode(imageBase64);
            const hash = GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, bytes);
            return {...rest, hash, imagePath: this.writeImage(hash, bytes)};
        });
        return {...data, items};
    }
}
