// État de Clipdeck : fonctions pures, chaque mise à jour renvoie un nouvel état.
//
// item  = {id, kind, text, hash, createdAt, ocrText?, imagePath?, uris?, starred?}
// board = {id, name, items: item[]}   (copies : survivent à l'historique)
// stack = item[]                       (FIFO, collage séquentiel)

export const KINDS = ['text', 'link', 'code', 'image', 'file'];
export const DEFAULT_BOARD_ID = 'favoris';

/** @returns {{items: object[], boards: object[], stack: object[]}} */
export function emptyState() {
    return {items: [], boards: [{id: DEFAULT_BOARD_ID, name: 'Favoris', items: []}], stack: []};
}

/**
 * Ajoute en tête ; un hash déjà connu remonte en tête (id conservé).
 * Les éléments `starred` ne sont jamais tronqués.
 */
export function addItem(state, item, maxSize) {
    const existing = state.items.find(i => i.hash === item.hash);
    const head = existing ? {...existing, createdAt: item.createdAt} : item;
    const rest = state.items.filter(i => i.hash !== item.hash);
    let kept = 1;
    const items = [head, ...rest.filter(i => {
        if (i.starred)
            return true;
        kept += 1;
        return kept <= maxSize;
    })];
    return {...state, items};
}

export function removeItem(state, id) {
    return removeItems(state, [id]);
}

export function removeItems(state, ids) {
    const drop = new Set(ids);
    return {...state, items: state.items.filter(i => !drop.has(i.id))};
}

export function setStarred(state, ids, starred) {
    const on = new Set(ids);
    return {...state, items: state.items.map(i => on.has(i.id) ? {...i, starred} : i)};
}

/** Replaces an item's text; the edit is plain text, so its formatting goes. */
export function editItem(state, id, text, hash) {
    const items = state.items.map(i => {
        if (i.id !== id)
            return i;
        const {html: _html, rtf: _rtf, ...rest} = i;
        return {...rest, text, hash};
    });
    return {...state, items};
}

export function clearHistory(state) {
    return {...state, items: state.items.filter(i => i.starred)};
}

export function toggleStar(state, id) {
    return {...state, items: state.items.map(i => i.id === id ? {...i, starred: !i.starred} : i)};
}

export function setOcr(state, id, ocrText) {
    return {...state, items: state.items.map(i => i.id === id ? {...i, ocrText} : i)};
}

export function addBoard(state, id, name) {
    return {...state, boards: [...state.boards, {id, name, items: []}]};
}

export function removeBoard(state, id) {
    const boards = state.boards.filter(b => b.id !== id);
    return {...state, boards: boards.length ? boards : emptyState().boards};
}

const snapshot = (item, id) => {
    const {starred: _s, ...rest} = item;
    return {...rest, id};
};

export function pinToBoard(state, boardId, item, newId) {
    return {
        ...state,
        boards: state.boards.map(b => {
            if (b.id !== boardId || b.items.some(i => i.hash === item.hash))
                return b;
            return {...b, items: [...b.items, snapshot(item, newId)]};
        }),
    };
}

export function unpinFromBoard(state, boardId, itemId) {
    return unpinItems(state, boardId, [itemId]);
}

export function unpinItems(state, boardId, itemIds) {
    const drop = new Set(itemIds);
    return {
        ...state,
        boards: state.boards.map(b => b.id === boardId
            ? {...b, items: b.items.filter(i => !drop.has(i.id))}
            : b),
    };
}

export function pushStack(state, item, newId) {
    return {...state, stack: [...state.stack, snapshot(item, newId)]};
}

export function removeFromStack(state, id) {
    return removeStackItems(state, [id]);
}

export function removeStackItems(state, ids) {
    const drop = new Set(ids);
    return {...state, stack: state.stack.filter(i => !drop.has(i.id))};
}

export function clearStack(state) {
    return {...state, stack: []};
}

/** @returns {[object|null, object]} le premier élément et le nouvel état */
export function popStack(state) {
    if (state.stack.length === 0)
        return [null, state];
    const [first, ...rest] = state.stack;
    return [first, {...state, stack: rest}];
}

/** Ensemble des chemins d'images encore utilisés (pour le ménage disque). */
export function referencedImages(state) {
    const all = [...state.items, ...state.stack, ...state.boards.flatMap(b => b.items)];
    return new Set(all.map(i => i.imagePath).filter(Boolean));
}

export function exportBoard(board) {
    const items = board.items.map(({id: _id, imagePath: _p, ...rest}) => rest);
    return {format: 'clipdeck-board', version: 1, name: board.name, items};
}

function validateItem(raw) {
    if (!raw || typeof raw !== 'object' || !KINDS.includes(raw.kind) ||
        typeof (raw.text ?? '') !== 'string' || typeof raw.hash !== 'string')
        throw new Error('Tableau invalide : élément mal formé');
    return raw;
}

/**
 * @param {object} state
 * @param {unknown} data contenu JSON importé (non fiable)
 * @param {() => string} newId générateur d'identifiants
 */
export function importBoard(state, data, newId) {
    if (!data || data.format !== 'clipdeck-board' || data.version !== 1)
        throw new Error('Format de tableau inconnu');
    if (typeof data.name !== 'string' || !Array.isArray(data.items))
        throw new Error('Tableau invalide : nom ou éléments manquants');
    const items = data.items.map(validateItem).map(i => ({...i, id: newId()}));
    return {...state, boards: [...state.boards, {id: newId(), name: data.name, items}]};
}

/** Relit un état sauvegardé ; un fichier abîmé donne un état vide. */
export function loadState(json) {
    try {
        const raw = JSON.parse(json);
        const base = emptyState();
        return {
            items: Array.isArray(raw.items) ? raw.items : base.items,
            boards: Array.isArray(raw.boards) && raw.boards.length ? raw.boards : base.boards,
            stack: Array.isArray(raw.stack) ? raw.stack : base.stack,
        };
    } catch {
        return emptyState();
    }
}
