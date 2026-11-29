// SPDX-License-Identifier: MIT
// The few words only the native app says (the menu bar's menu). Everything else comes
// from the shared interface words (app/src/i18n.ts) through the engine.

enum NativeWords {
    static func menu(_ lang: String, paused: Bool) -> (open: String, skipNext: String, pause: String, update: String, settings: String, quit: String) {
        lang == "fr"
            ? ("Ouvrir Pastille", "Ne pas garder la prochaine copie", paused ? "Reprendre" : "Pause d’une heure", "Rechercher les mises à jour…", "Réglages…", "Quitter Pastille")
            : ("Open Pastille", "Don’t keep the next copy", paused ? "Resume recording" : "Pause for an hour", "Check for Updates…", "Settings…", "Quit Pastille")
    }
}
