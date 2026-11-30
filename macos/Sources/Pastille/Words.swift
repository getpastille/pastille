// SPDX-License-Identifier: MIT
// The few words only the native app says (the menu bar's menu). Everything else comes
// from the shared interface words (app/src/i18n.ts) through the engine.

enum NativeWords {
    static func menu(_ lang: String, paused: Bool) -> (open: String, skipNext: String, pause: String, update: String, settings: String, quit: String) {
        lang == "fr"
            ? ("Ouvrir Pastille", "Ne pas garder la prochaine copie", paused ? "Reprendre" : "Pause d’une heure", "Rechercher les mises à jour…", "Réglages…", "Quitter Pastille")
            : ("Open Pastille", "Don’t keep the next copy", paused ? "Resume recording" : "Pause for an hour", "Check for Updates…", "Settings…", "Quit Pastille")
    }

    /// Said when the keychain gave no key: the history stays in memory, nothing is written in clear.
    static func unsealed(_ lang: String) -> (menu: String, title: String, body: String, keep: String, quit: String) {
        lang == "fr"
            ? ("Historique non enregistré : le trousseau a refusé la clé",
               "Votre historique ne sera pas enregistré",
               "Le trousseau n’a pas donné la clé qui chiffre l’historique. Pastille garde vos copies en mémoire jusqu’à ce que vous le quittiez, sans rien écrire en clair sur le disque. Votre historique chiffré reste intact : relancez Pastille et choisissez « Toujours autoriser » pour le retrouver.",
               "Continuer en mémoire", "Quitter Pastille")
            : ("History not saved: the keychain refused the key",
               "Your history will not be saved",
               "The keychain did not give the key that encrypts the history. Pastille keeps your copies in memory until you quit it, and writes nothing in clear on the disk. Your encrypted history is untouched: reopen Pastille and choose “Always Allow” to get it back.",
               "Keep in Memory", "Quit Pastille")
    }
}
