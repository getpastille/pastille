import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const parseList = text => text.split(',').map(s => s.trim()).filter(Boolean);

function shortcutRow(settings, key, title) {
    const row = new Adw.EntryRow({title, text: settings.get_strv(key).join(', '), show_apply_button: true});
    row.connect('apply', () => settings.set_strv(key, parseList(row.text)));
    return row;
}

export default class ClipdeckPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();

        const general = new Adw.PreferencesGroup({title: 'Historique'});
        const size = new Adw.SpinRow({
            title: 'Taille de l’historique',
            subtitle: 'Les éléments étoilés ne sont jamais effacés',
            adjustment: new Gtk.Adjustment({lower: 20, upper: 5000, step_increment: 10}),
        });
        settings.bind('history-size', size, 'value', Gio.SettingsBindFlags.DEFAULT);
        general.add(size);
        const paused = new Adw.SwitchRow({title: 'Mode privé', subtitle: 'Ne rien enregistrer'});
        settings.bind('paused', paused, 'active', Gio.SettingsBindFlags.DEFAULT);
        general.add(paused);
        page.add(general);

        const ocr = new Adw.PreferencesGroup({
            title: 'Recherche dans les images (OCR local)',
            description: 'Nécessite : sudo apt install tesseract-ocr tesseract-ocr-fra',
        });
        const ocrOn = new Adw.SwitchRow({title: 'Lire le texte des images et captures'});
        settings.bind('enable-ocr', ocrOn, 'active', Gio.SettingsBindFlags.DEFAULT);
        ocr.add(ocrOn);
        const langs = new Adw.EntryRow({title: 'Langues (ex. fra+eng)'});
        settings.bind('ocr-languages', langs, 'text', Gio.SettingsBindFlags.DEFAULT);
        ocr.add(langs);
        page.add(ocr);

        const privacy = new Adw.PreferencesGroup({title: 'Confidentialité'});
        const ignored = new Adw.EntryRow({
            title: 'Applications ignorées (classes de fenêtre, séparées par des virgules)',
            text: settings.get_strv('ignored-apps').join(', '), show_apply_button: true,
        });
        ignored.connect('apply', () => settings.set_strv('ignored-apps', parseList(ignored.text)));
        privacy.add(ignored);
        page.add(privacy);

        const keys = new Adw.PreferencesGroup({
            title: 'Raccourcis',
            description: 'Format GTK, ex. <Super><Shift>v',
        });
        keys.add(shortcutRow(settings, 'toggle-menu', 'Ouvrir Clipdeck'));
        keys.add(shortcutRow(settings, 'paste-next-in-stack', 'Coller le suivant de la pile'));
        page.add(keys);

        window.add(page);
    }
}
