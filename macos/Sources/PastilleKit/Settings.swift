// SPDX-License-Identifier: MIT
// The settings as the engine normalises them (app/src/settings.ts), for what the native side acts
// on: the shortcut, a pause, excluded apps, opening at login.

import Foundation

public struct Settings: Codable, Equatable {
    public var lang: String
    public var openShortcut: String
    public var keepDays: Int
    public var cleanLinks: Bool
    public var rejoinPdf: Bool
    public var tidyAi: Bool
    public var hideSecrets: Bool
    public var excludedApps: [SourceApp]
    public var openAtLogin: Bool
    public var pausedUntil: Double

    public var captureRules: CaptureRules {
        CaptureRules(pausedUntil: pausedUntil, excluded: Set(excludedApps.map(\.bundle)))
    }

    public static func defaults(lang: String) -> Settings {
        Settings(lang: lang, openShortcut: "Cmd+Shift+V", keepDays: 0, cleanLinks: true, rejoinPdf: true, tidyAi: true,
                 hideSecrets: true, excludedApps: [], openAtLogin: true, pausedUntil: 0)
    }

    /// As a JSON object, for the palette's code.
    public var dictionary: [String: Any] {
        (try? JSONSerialization.jsonObject(with: JSONEncoder().encode(self)) as? [String: Any]) ?? [:]
    }

    public static func decode(_ json: String) throws -> Settings {
        try JSONDecoder().decode(Settings.self, from: Data(json.utf8))
    }

    public func json() -> String {
        (try? String(decoding: JSONEncoder().encode(self), as: UTF8.self)) ?? "{}"
    }
}

/// The opening shortcuts offered, as the settings name them.
public let openShortcuts = ["Cmd+P", "Cmd+Shift+V", "Cmd+Alt+V", "Cmd+Ctrl+V"]
public let keepDayChoices = [0, 1, 7, 30, 90]

/// ⌘⇧V for "Cmd+Shift+V".
public func prettyShortcut(_ accel: String) -> String {
    accel.replacingOccurrences(of: "Cmd+", with: "⌘").replacingOccurrences(of: "Shift+", with: "⇧")
        .replacingOccurrences(of: "Alt+", with: "⌥").replacingOccurrences(of: "Ctrl+", with: "⌃")
}
