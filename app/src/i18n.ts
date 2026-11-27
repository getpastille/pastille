// SPDX-License-Identifier: GPL-2.0-or-later
// Interface words in each language. English is the default.

export const LANGS = ['en', 'fr'] as const;
export type Lang = typeof LANGS[number];

const en = {
    'lang.name': 'English',
    'app.name': 'Pastille',
    'tab.history': 'History', 'tab.boards': 'Boards', 'tab.stack': 'Stack', 'tabs.label': 'Show',
    'search.label': 'Search', 'search.placeholder': 'Search your clipboard',
    'kind.label': 'Kind',
    'filter.all': 'All', 'filter.text': 'Text', 'filter.link': 'Links', 'filter.image': 'Images',
    'filter.code': 'Code', 'filter.file': 'Files',
    'kind.text': 'Text', 'kind.link': 'Link', 'kind.code': 'Code', 'kind.image': 'Image', 'kind.file': 'Files',
    'section.kept': 'Kept', 'day.today': 'Today', 'day.yesterday': 'Yesterday', 'day.older': 'Older',
    'ago.now': 'now', 'ago.min': '{n} min', 'ago.hour': '{n} h', 'ago.day': '{n} d',
    'detail.kept': 'Kept', 'detail.ocr': 'text read', 'detail.secret': 'hidden, forgotten in an hour',
    'detail.files.one': '1 file', 'detail.files.other': '{n} files',
    'burst': '{n} copies', 'burst.from': 'from {app}',
    'results.one': '1 result', 'results.other': '{n} results',
    'empty.history': 'Nothing copied yet', 'empty.historyText': 'Copy some text, a link or an image. It shows up here.',
    'empty.search': 'Nothing matches', 'empty.searchText': 'No copy contains “{q}”.',
    'empty.board': 'This board is empty', 'empty.boardText': 'Pin a copy here with {key}, or write a snippet above.',
    'empty.stack': 'The stack is empty', 'empty.stackText': 'Queue copies with ⇧↵, then {key} pastes them in order.',
    'board.label': 'Board', 'board.default': 'Favorites', 'board.newOption': 'New board…', 'board.snippet': 'New snippet… {{date}} {{clipboard}}',
    'status.tip': 'Tip: {tip}', 'status.paused': 'Paused: nothing is recorded',
    'status.ignored.one': '1 password ignored today', 'status.ignored.other': '{n} passwords ignored today',
    'status.excluded.one': '1 copy from an excluded app skipped', 'status.excluded.other': '{n} copies from excluded apps skipped',
    'status.marked': '{n} selected', 'status.stackNext': '{key} pastes the next one',
    'footer.actions': 'Actions',
    'flash.pasteFailed': 'Could not paste: {error}', 'flash.deleted': '{n} deleted · {mod}Z to undo',
    'flash.restored': 'Restored', 'flash.copied': 'Copied', 'flash.kept': 'Kept', 'flash.unkept': 'No longer kept',
    'flash.pinned': 'Pinned to {board}', 'flash.stacked': '{n} in the stack', 'flash.excluded': '{app} is excluded',
    'flash.edited': 'Saved',
    'tip.actions': '{mod}K shows every action and its shortcut.',
    'tip.selectAll': '{mod}A selects every copy, ⌫ deletes them, {mod}Z brings them back.',
    'tip.original': '⌥↵ pastes the original, without formatting or tidying.',
    'tip.stack': '⇧↵ queues a copy; {next} pastes the queue in order.',
    'tip.pin': '{mod}T pins a copy to the board you choose.',
    'tip.preview': '{mod}Y shows a copy in full; {mod}E edits it.',
    'tip.app': 'Type app:safari to see only what came from Safari.',
    'tip.number': '{mod}1 to {mod}9 paste the numbered copy at once.',
    'action.paste': 'Paste', 'action.pasteOriginal': 'Paste original', 'action.stack': 'Add to the stack',
    'action.preview': 'Show in full', 'action.edit': 'Edit', 'action.pin': 'Pin to a board…',
    'action.keep': 'Keep', 'action.unkeep': 'Stop keeping', 'action.copy': 'Copy without pasting',
    'action.delete': 'Delete', 'action.undo': 'Undo the last deletion', 'action.selectAll': 'Select all',
    'action.exclude': 'Exclude {app}', 'action.settings': 'Settings', 'action.pause': 'Pause recording',
    'action.resume': 'Resume recording', 'action.clearHistory': 'Clear the history (kept copies stay)',
    'action.clearStack': 'Empty the stack', 'action.removeBoard': 'Delete the board “{board}”',
    'actions.title': 'Actions', 'actions.filter': 'Find an action',
    'boards.title': 'Choose a board', 'boards.new': 'New board name', 'boards.create': 'Create “{name}”',
    'preview.title': 'Preview', 'edit.title': 'Edit', 'edit.hint': '{mod}↵ saves and pastes · Esc cancels',
    'settings.title': 'Settings', 'settings.language': 'Language', 'settings.open': 'Open Pastille',
    'settings.keep': 'Keep copies for', 'keep.0': 'Always', 'keep.1': 'One day', 'keep.7': 'One week',
    'keep.30': 'One month', 'keep.90': 'Three months',
    'settings.cleanLinks': 'Remove tracking from links when pasting',
    'settings.rejoinPdf': 'Rejoin text copied from PDFs',
    'settings.hideSecrets': 'Hide keys and tokens, forget them after an hour',
    'settings.openAtLogin': 'Open at login, reopen if it stops',
    'settings.paused': 'Pause recording',
    'settings.excluded': 'Excluded apps', 'settings.noExcluded': 'None. Exclude an app from one of its copies with {mod}K.',
    'settings.allow': 'Allow {app} again', 'settings.speed': 'Opens in {ms} ms (median of the last {n})',
    'settings.speedUnknown': 'Opening time shows after the next opening.',
    'access.title': 'Allow pasting',
    'access.text': 'Pastille pastes by pressing ⌘V for you in the app you were using. macOS asks you to allow this once, under Privacy & Security, Accessibility.',
    'access.open': 'Open Settings', 'access.copy': 'Copy only', 'access.waiting': 'Waiting for the permission…',
    'tray.open': 'Open Pastille', 'tray.pause': 'Pause recording', 'tray.resume': 'Resume recording',
    'tray.settings': 'Settings…', 'tray.quit': 'Quit Pastille',
    'error.start': 'Pastille could not start: {error}',
};

export type Key = keyof typeof en;

const fr: Record<Key, string> = {
    'lang.name': 'Français',
    'app.name': 'Pastille',
    'tab.history': 'Historique', 'tab.boards': 'Tableaux', 'tab.stack': 'Pile', 'tabs.label': 'Afficher',
    'search.label': 'Rechercher', 'search.placeholder': 'Chercher dans le presse-papier',
    'kind.label': 'Type',
    'filter.all': 'Tout', 'filter.text': 'Texte', 'filter.link': 'Liens', 'filter.image': 'Images',
    'filter.code': 'Code', 'filter.file': 'Fichiers',
    'kind.text': 'Texte', 'kind.link': 'Lien', 'kind.code': 'Code', 'kind.image': 'Image', 'kind.file': 'Fichiers',
    'section.kept': 'Gardés', 'day.today': 'Aujourd’hui', 'day.yesterday': 'Hier', 'day.older': 'Plus ancien',
    'ago.now': 'à l’instant', 'ago.min': '{n} min', 'ago.hour': '{n} h', 'ago.day': '{n} j',
    'detail.kept': 'Gardé', 'detail.ocr': 'texte lu', 'detail.secret': 'masqué, oublié dans une heure',
    'detail.files.one': '1 fichier', 'detail.files.other': '{n} fichiers',
    'burst': '{n} copies', 'burst.from': 'depuis {app}',
    'results.one': '1 résultat', 'results.other': '{n} résultats',
    'empty.history': 'Rien de copié pour l’instant', 'empty.historyText': 'Copiez un texte, un lien ou une image : il apparaît ici.',
    'empty.search': 'Aucun résultat', 'empty.searchText': 'Aucune copie ne contient « {q} ».',
    'empty.board': 'Ce tableau est vide', 'empty.boardText': 'Épinglez une copie ici avec {key}, ou écrivez un snippet ci-dessus.',
    'empty.stack': 'La pile est vide', 'empty.stackText': 'Mettez des copies en file avec ⇧↵, puis {key} les colle dans l’ordre.',
    'board.label': 'Tableau', 'board.default': 'Favoris', 'board.newOption': 'Nouveau tableau…', 'board.snippet': 'Nouveau snippet… {{date}} {{clipboard}}',
    'status.tip': 'Astuce : {tip}', 'status.paused': 'En pause : rien n’est enregistré',
    'status.ignored.one': '1 mot de passe ignoré aujourd’hui', 'status.ignored.other': '{n} mots de passe ignorés aujourd’hui',
    'status.excluded.one': '1 copie d’une app exclue ignorée', 'status.excluded.other': '{n} copies d’apps exclues ignorées',
    'status.marked': '{n} sélectionné(s)', 'status.stackNext': '{key} colle le suivant',
    'footer.actions': 'Actions',
    'flash.pasteFailed': 'Collage impossible : {error}', 'flash.deleted': '{n} supprimé(s) · {mod}Z pour annuler',
    'flash.restored': 'Restauré', 'flash.copied': 'Copié', 'flash.kept': 'Gardé', 'flash.unkept': 'Plus gardé',
    'flash.pinned': 'Épinglé dans {board}', 'flash.stacked': '{n} dans la pile', 'flash.excluded': '{app} est exclue',
    'flash.edited': 'Enregistré',
    'tip.actions': '{mod}K montre toutes les actions et leurs raccourcis.',
    'tip.selectAll': '{mod}A sélectionne tout, ⌫ supprime, {mod}Z fait revenir.',
    'tip.original': '⌥↵ colle l’original, sans mise en forme ni nettoyage.',
    'tip.stack': '⇧↵ met une copie en file ; {next} colle la file dans l’ordre.',
    'tip.pin': '{mod}T épingle une copie dans le tableau de votre choix.',
    'tip.preview': '{mod}Y montre une copie en entier ; {mod}E la modifie.',
    'tip.app': 'Tapez app:safari pour ne voir que ce qui vient de Safari.',
    'tip.number': '{mod}1 à {mod}9 collent directement la copie numérotée.',
    'action.paste': 'Coller', 'action.pasteOriginal': 'Coller l’original', 'action.stack': 'Ajouter à la pile',
    'action.preview': 'Voir en entier', 'action.edit': 'Modifier', 'action.pin': 'Épingler dans un tableau…',
    'action.keep': 'Garder', 'action.unkeep': 'Ne plus garder', 'action.copy': 'Copier sans coller',
    'action.delete': 'Supprimer', 'action.undo': 'Annuler la dernière suppression', 'action.selectAll': 'Tout sélectionner',
    'action.exclude': 'Exclure {app}', 'action.settings': 'Réglages', 'action.pause': 'Mettre en pause',
    'action.resume': 'Reprendre l’enregistrement', 'action.clearHistory': 'Vider l’historique (les copies gardées restent)',
    'action.clearStack': 'Vider la pile', 'action.removeBoard': 'Supprimer le tableau « {board} »',
    'actions.title': 'Actions', 'actions.filter': 'Chercher une action',
    'boards.title': 'Choisir un tableau', 'boards.new': 'Nom du nouveau tableau', 'boards.create': 'Créer « {name} »',
    'preview.title': 'Aperçu', 'edit.title': 'Modifier', 'edit.hint': '{mod}↵ enregistre et colle · Échap annule',
    'settings.title': 'Réglages', 'settings.language': 'Langue', 'settings.open': 'Ouvrir Pastille',
    'settings.keep': 'Garder les copies', 'keep.0': 'Toujours', 'keep.1': 'Un jour', 'keep.7': 'Une semaine',
    'keep.30': 'Un mois', 'keep.90': 'Trois mois',
    'settings.cleanLinks': 'Retirer le pistage des liens au collage',
    'settings.rejoinPdf': 'Recoller le texte copié d’un PDF',
    'settings.hideSecrets': 'Masquer clés et jetons, les oublier après une heure',
    'settings.openAtLogin': 'Ouvrir à la connexion, relancer si elle s’arrête',
    'settings.paused': 'Mettre l’enregistrement en pause',
    'settings.excluded': 'Apps exclues', 'settings.noExcluded': 'Aucune. Excluez une app depuis une de ses copies avec {mod}K.',
    'settings.allow': 'Autoriser à nouveau {app}', 'settings.speed': 'S’ouvre en {ms} ms (médiane des {n} dernières fois)',
    'settings.speedUnknown': 'Le temps d’ouverture s’affiche après la prochaine ouverture.',
    'access.title': 'Autoriser le collage',
    'access.text': 'Pastille colle en appuyant sur ⌘V à votre place dans l’app où vous étiez. macOS demande de l’autoriser une fois, dans Confidentialité et sécurité, Accessibilité.',
    'access.open': 'Ouvrir les Réglages', 'access.copy': 'Copier seulement', 'access.waiting': 'En attente de l’autorisation…',
    'tray.open': 'Ouvrir Pastille', 'tray.pause': 'Mettre en pause', 'tray.resume': 'Reprendre',
    'tray.settings': 'Réglages…', 'tray.quit': 'Quitter Pastille',
    'error.start': 'Pastille n’a pas pu démarrer : {error}',
};

const WORDS: Record<Lang, Record<Key, string>> = {en, fr};

export type Words = (key: Key, vars?: Record<string, string | number>) => string;

/** Words of one language; `{name}` is replaced by `vars.name`, `{{…}}` is left as written. */
export function words(lang: Lang): Words {
    return (key, vars = {}) => WORDS[lang][key].replace(/(?<!\{)\{(\w+)\}(?!\})/g,
        (all, name: string) => (name in vars ? String(vars[name]) : all));
}

/** One or many, by the count. */
export function plural(w: Words, base: string, n: number, vars: Record<string, string | number> = {}): string {
    return w(`${base}.${n === 1 ? 'one' : 'other'}` as Key, {n, ...vars});
}

export function isLang(value: unknown): value is Lang {
    return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

export const TIPS = [
    'tip.actions', 'tip.selectAll', 'tip.original', 'tip.stack', 'tip.pin', 'tip.preview', 'tip.app', 'tip.number',
] as const satisfies readonly Key[];
