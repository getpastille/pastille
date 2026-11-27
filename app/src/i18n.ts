// SPDX-License-Identifier: GPL-2.0-or-later
// Interface words in each language. English is the default; the choice is kept on this machine.

export const LANGS = ['en', 'fr'] as const;
export type Lang = typeof LANGS[number];

const LANG_KEY = 'clipdeck.lang';

const en = {
    'lang.name': 'English',
    'tab.history': 'History',
    'tab.boards': 'Boards',
    'tab.stack': 'Stack · {n}',
    'search.placeholder': 'Search… (text, images, links)',
    'filter.all': 'All', 'filter.text': 'Text', 'filter.link': 'Links', 'filter.image': 'Images', 'filter.code': 'Code',
    'kind.text': 'Text', 'kind.link': 'Link', 'kind.code': 'Code', 'kind.image': 'Image', 'kind.file': 'Files',
    'day.today': 'Today', 'day.yesterday': 'Yesterday', 'day.older': 'Older',
    'ago.now': 'just now', 'ago.min': '{n} min', 'ago.hour': '{n} h', 'ago.day': '{n} d',
    'meta.ocr': 'text read', 'meta.starred': '★ kept',
    'subtitle.paused': 'Paused: nothing is recorded',
    'subtitle.count': '{n} items', 'subtitle.ocr': '{n} images read', 'subtitle.local': '100% local',
    'results.one': '1 result', 'results.other': '{n} results',
    'empty.noResult': 'No result', 'empty.noResultText': 'Nothing contains “{q}”.',
    'empty.history': 'Nothing yet', 'empty.historyText': 'Copy some text, a link or an image: it will show up here.',
    'empty.board': 'Empty board', 'empty.boardText': 'Pin from the history, or write a snippet above.',
    'empty.stack': 'Empty stack', 'empty.stackText': 'Add items with “+”, then {key} pastes them one by one.',
    'boards.title': 'Boards', 'boards.new': '+ New board…', 'boards.snippet': 'Snippet… {{date}} {{time}} {{clipboard}}',
    'boards.remove': 'Delete this board',
    'action.keep': 'Keep (never erased)', 'action.unkeep': 'Stop keeping', 'action.pin': 'Pin to “{board}”',
    'action.stack': 'Add to the stack', 'action.delete': 'Delete', 'action.unpin': 'Remove from the board',
    'action.unstack': 'Remove from the stack',
    'stack.next': 'Paste next: {key}', 'stack.clear': 'Clear',
    'footer.pause': '⏸ Pause', 'footer.resume': '▶ Resume', 'footer.clear': 'Clear history',
    'footer.confirm': 'Confirm: erase everything?', 'footer.help': 'Shortcuts',
    'flash.pasteFailed': 'Paste failed: {error}', 'flash.pinned': 'Pinned to “{board}”', 'flash.pinnedMany': '{n} pinned to “{board}”',
    'flash.stacked': 'Added to the stack ({n})', 'flash.cleared': 'History cleared (★ kept)',
    'flash.deleted': '{n} deleted · {mod}Z to undo', 'flash.restored': 'Restored', 'flash.copied': 'Copied',
    'flash.kept': '{n} kept', 'flash.unkept': '{n} no longer kept',
    'marks.count': '{n} selected', 'marks.hint': '⌫ delete · {mod}S keep · {mod}E stack · Esc unselect',
    'keys.base': '↵ paste · {mod}1…9 · ↑↓ · ⌫ · {mod}/ shortcuts',
    'tip.prefix': 'Tip: ',
    'tip.selectAll': '{mod}A selects every item, ⌫ deletes them.',
    'tip.shiftSelect': '⇧↑↓ or ⇧-click extends the selection.',
    'tip.modClick': '{mod}-click picks items one by one.',
    'tip.undo': 'Deleted by mistake? {mod}Z brings it back.',
    'tip.number': '{mod}1…9 pastes the numbered item at once.',
    'tip.keep': '{mod}S keeps an item: it is never erased.',
    'tip.stack': '{mod}E queues items, then {next} pastes them in order.',
    'tip.copy': '{mod}C copies an item without pasting it.',
    'tip.tabs': 'Tab switches between History, Boards and Stack.',
    'tip.typo': 'Search forgives one typo per word, and reads inside images.',
    'help.title': 'Keyboard shortcuts', 'help.close': 'Esc or {mod}/ to close',
    'help.paste': 'Paste the focused item', 'help.pasteN': 'Paste item 1 to 9', 'help.move': 'Move',
    'help.extend': 'Extend the selection', 'help.pick': 'Pick items one by one', 'help.all': 'Select all (again to unselect)',
    'help.delete': 'Delete the selection or the focused item', 'help.undo': 'Undo the last deletion',
    'help.keep': 'Keep (star)', 'help.stack': 'Add to the paste stack', 'help.pin': 'Pin to the active board',
    'help.copy': 'Copy without pasting', 'help.tabs': 'Next / previous tab', 'help.search': 'Back to search',
    'help.escape': 'Unselect, then close', 'help.open': 'Open Clipdeck (anywhere)', 'help.next': 'Paste next from the stack (anywhere)',
    'help.language': 'Language',
    'tray.open': 'Open Clipdeck ({key})', 'tray.quit': 'Quit',
    'error.start': 'Clipdeck could not start: {error}',
};

type Key = keyof typeof en;

const fr: Record<Key, string> = {
    'lang.name': 'Français',
    'tab.history': 'Historique',
    'tab.boards': 'Tableaux',
    'tab.stack': 'Pile · {n}',
    'search.placeholder': 'Rechercher… (texte, images, liens)',
    'filter.all': 'Tout', 'filter.text': 'Texte', 'filter.link': 'Liens', 'filter.image': 'Images', 'filter.code': 'Code',
    'kind.text': 'Texte', 'kind.link': 'Lien', 'kind.code': 'Code', 'kind.image': 'Image', 'kind.file': 'Fichiers',
    'day.today': 'Aujourd’hui', 'day.yesterday': 'Hier', 'day.older': 'Plus ancien',
    'ago.now': 'à l’instant', 'ago.min': '{n} min', 'ago.hour': '{n} h', 'ago.day': '{n} j',
    'meta.ocr': 'texte lu', 'meta.starred': '★ gardé',
    'subtitle.paused': 'En pause : rien n’est enregistré',
    'subtitle.count': '{n} éléments', 'subtitle.ocr': '{n} images lues', 'subtitle.local': '100 % local',
    'results.one': '1 résultat', 'results.other': '{n} résultats',
    'empty.noResult': 'Aucun résultat', 'empty.noResultText': 'Rien ne contient « {q} ».',
    'empty.history': 'Rien pour l’instant', 'empty.historyText': 'Copiez du texte, un lien ou une image : il apparaîtra ici.',
    'empty.board': 'Tableau vide', 'empty.boardText': 'Épinglez depuis l’historique, ou écrivez un snippet ci-dessus.',
    'empty.stack': 'Pile vide', 'empty.stackText': 'Ajoutez des éléments avec « + », puis {key} les colle un par un.',
    'boards.title': 'Tableaux', 'boards.new': '+ Nouveau tableau…', 'boards.snippet': 'Snippet… {{date}} {{time}} {{clipboard}}',
    'boards.remove': 'Supprimer ce tableau',
    'action.keep': 'Garder (jamais effacé)', 'action.unkeep': 'Ne plus garder', 'action.pin': 'Épingler dans « {board} »',
    'action.stack': 'Ajouter à la pile', 'action.delete': 'Supprimer', 'action.unpin': 'Retirer du tableau',
    'action.unstack': 'Retirer de la pile',
    'stack.next': 'Coller le suivant : {key}', 'stack.clear': 'Vider',
    'footer.pause': '⏸ Pause', 'footer.resume': '▶ Reprendre', 'footer.clear': 'Vider l’historique',
    'footer.confirm': 'Confirmer : tout effacer ?', 'footer.help': 'Raccourcis',
    'flash.pasteFailed': 'Échec du collage : {error}', 'flash.pinned': 'Épinglé dans « {board} »', 'flash.pinnedMany': '{n} épinglés dans « {board} »',
    'flash.stacked': 'Ajouté à la pile ({n})', 'flash.cleared': 'Historique vidé (★ gardés)',
    'flash.deleted': '{n} supprimé(s) · {mod}Z pour annuler', 'flash.restored': 'Restauré', 'flash.copied': 'Copié',
    'flash.kept': '{n} gardé(s)', 'flash.unkept': '{n} plus gardé(s)',
    'marks.count': '{n} sélectionné(s)', 'marks.hint': '⌫ supprimer · {mod}S garder · {mod}E pile · Échap désélectionner',
    'keys.base': '↵ coller · {mod}1…9 · ↑↓ · ⌫ · {mod}/ raccourcis',
    'tip.prefix': 'Astuce : ',
    'tip.selectAll': '{mod}A sélectionne tout, ⌫ supprime la sélection.',
    'tip.shiftSelect': '⇧↑↓ ou ⇧-clic étend la sélection.',
    'tip.modClick': '{mod}-clic choisit les éléments un par un.',
    'tip.undo': 'Supprimé par erreur ? {mod}Z le fait revenir.',
    'tip.number': '{mod}1…9 colle directement l’élément numéroté.',
    'tip.keep': '{mod}S garde un élément : il n’est jamais effacé.',
    'tip.stack': '{mod}E met des éléments en file, puis {next} les colle dans l’ordre.',
    'tip.copy': '{mod}C copie un élément sans le coller.',
    'tip.tabs': 'Tab passe d’Historique à Tableaux et à Pile.',
    'tip.typo': 'La recherche pardonne une faute par mot, et lit dans les images.',
    'help.title': 'Raccourcis clavier', 'help.close': 'Échap ou {mod}/ pour fermer',
    'help.paste': 'Coller l’élément actif', 'help.pasteN': 'Coller l’élément 1 à 9', 'help.move': 'Se déplacer',
    'help.extend': 'Étendre la sélection', 'help.pick': 'Choisir un par un', 'help.all': 'Tout sélectionner (encore pour désélectionner)',
    'help.delete': 'Supprimer la sélection ou l’élément actif', 'help.undo': 'Annuler la dernière suppression',
    'help.keep': 'Garder (étoile)', 'help.stack': 'Ajouter à la pile de collage', 'help.pin': 'Épingler dans le tableau actif',
    'help.copy': 'Copier sans coller', 'help.tabs': 'Onglet suivant / précédent', 'help.search': 'Revenir à la recherche',
    'help.escape': 'Désélectionner, puis fermer', 'help.open': 'Ouvrir Clipdeck (partout)', 'help.next': 'Coller le suivant de la pile (partout)',
    'help.language': 'Langue',
    'tray.open': 'Ouvrir Clipdeck ({key})', 'tray.quit': 'Quitter',
    'error.start': 'Clipdeck n’a pas pu démarrer : {error}',
};

const WORDS: Record<Lang, Record<Key, string>> = {en, fr};

export type Words = (key: Key, vars?: Record<string, string | number>) => string;

/** Words of one language; `{name}` is replaced by `vars.name`, `{{…}}` is left as written. */
export function words(lang: Lang): Words {
    return (key, vars = {}) => WORDS[lang][key].replace(/(?<!\{)\{(\w+)\}(?!\})/g,
        (all, name: string) => (name in vars ? String(vars[name]) : all));
}

export function isLang(value: unknown): value is Lang {
    return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

export function readLang(): Lang {
    try {
        const saved = localStorage.getItem(LANG_KEY);
        return isLang(saved) ? saved : 'en';
    } catch {
        return 'en';
    }
}

export function writeLang(lang: Lang): void {
    try {
        localStorage.setItem(LANG_KEY, lang);
    } catch {
        console.warn('clipdeck: storage unavailable, the language holds for this session only');
    }
}

export const TIPS = [
    'tip.selectAll', 'tip.undo', 'tip.shiftSelect', 'tip.modClick', 'tip.number',
    'tip.keep', 'tip.stack', 'tip.copy', 'tip.tabs', 'tip.typo',
] as const satisfies readonly Key[];
