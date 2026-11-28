// SPDX-License-Identifier: MIT
// The few words only the native app says (the menu, the palette's foot). Everything else comes
// from the shared interface words (app/src/i18n.ts) through the engine.

enum NativeWords {
    static func menu(_ lang: String, paused: Bool) -> (open: String, pause: String, settings: String, quit: String) {
        lang == "fr"
            ? ("Ouvrir Pastille", paused ? "Reprendre" : "Pause d’une heure", "Réglages…", "Quitter Pastille")
            : ("Open Pastille", paused ? "Resume recording" : "Pause for an hour", "Settings…", "Quit Pastille")
    }

    static func hints(_ lang: String) -> String {
        lang == "fr"
            ? "↵ coller · ⌥↵ original · ⌘⌫ oublier · ⌘S garder · ⌘, réglages"
            : "↵ paste · ⌥↵ original · ⌘⌫ forget · ⌘S keep · ⌘, settings"
    }

    static func paused(_ lang: String) -> String {
        lang == "fr" ? "En pause : rien n’est enregistré." : "Paused: nothing is recorded."
    }
}
