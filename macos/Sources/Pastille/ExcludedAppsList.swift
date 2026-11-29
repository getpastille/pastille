// SPDX-License-Identifier: MIT
// The settings' "nothing is kept from" list, as Maccy draws it: each app with its icon and a −
// to keep its copies again, "Add an app…" to pick one in /Applications, and a plain word on
// what the list can and cannot do.

import AppKit
import PastilleKit
import UniformTypeIdentifiers

enum ExcludedAppsList {
    /// The list's views; `retain` keeps their actions alive, `changed` redraws the window.
    static func views(_ apps: [SourceApp], host: PaletteHost, width: CGFloat,
                      retain: (SettingsWindow.Action) -> Void, changed: @escaping () -> Void) -> [NSView] {
        let word = { (key: String, vars: [String: Any]) in host.word(key, vars) }
        // A password app that is not installed stays protected but takes no room.
        let shown = apps.filter { !isProtectedDefault($0) || installed($0) != nil }
        var views: [NSView] = shown.isEmpty ? [note(word("settings.noExcluded", [:]).replacingOccurrences(of: "{mod}", with: "⌘"), width)] : []
        for app in shown {
            let remove = SettingsWindow.Action("−") {
                host.allow(app.bundle)
                changed()
            }
            remove.button.toolTip = word("settings.allow", ["app": app.name])
            remove.button.setAccessibilityLabel(remove.button.toolTip)
            retain(remove)
            views.append(row(app, remove: remove.button))
        }
        let add = SettingsWindow.Action(word("settings.addApp", [:])) {
            pick { picked in
                picked.forEach(host.exclude)
                changed()
            }
        }
        retain(add)
        views.append(add.button)
        views.append(note(word("settings.excludedNote", [:]), width))
        return views
    }

    private static func row(_ app: SourceApp, remove: NSButton) -> NSView {
        let look = installed(app)
        let icon = NSImageView(image: look?.icon ?? NSWorkspace.shared.icon(for: .application))
        icon.widthAnchor.constraint(equalToConstant: 18).isActive = true
        icon.heightAnchor.constraint(equalToConstant: 18).isActive = true
        let row = NSStackView(views: [icon, NSTextField(labelWithString: look?.name ?? app.name), remove])
        row.orientation = .horizontal
        row.spacing = 8
        return row
    }

    private static func note(_ text: String, _ width: CGFloat) -> NSTextField {
        let f = NSTextField(wrappingLabelWithString: text)
        f.textColor = .secondaryLabelColor
        f.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        f.preferredMaxLayoutWidth = width
        return f
    }

    private static func isProtectedDefault(_ app: SourceApp) -> Bool { protectedApps.contains { $0.bundle == app.bundle } }

    /// The app's name as the Finder shows it, and its icon, when it is installed.
    private static func installed(_ app: SourceApp) -> (name: String, icon: NSImage)? {
        guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: app.bundle) else { return nil }
        return (displayName(url), NSWorkspace.shared.icon(forFile: url.path))
    }

    private static func displayName(_ url: URL) -> String {
        let name = FileManager.default.displayName(atPath: url.path)
        return name.hasSuffix(".app") ? String(name.dropLast(4)) : name
    }

    /// Apps chosen in an open panel on /Applications; nothing when it is cancelled.
    private static func pick(_ done: @escaping ([SourceApp]) -> Void) {
        let panel = NSOpenPanel()
        panel.directoryURL = URL(fileURLWithPath: "/Applications")
        panel.allowedContentTypes = [.application]
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = false
        panel.begin { response in
            guard response == .OK else { return }
            done(panel.urls.compactMap { url in
                Bundle(url: url)?.bundleIdentifier.map { SourceApp(name: displayName(url), bundle: $0) }
            })
        }
    }
}
