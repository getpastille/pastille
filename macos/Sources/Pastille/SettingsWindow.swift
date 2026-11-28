// SPDX-License-Identifier: MIT
// The settings, in a native window: the language, the shortcut, how long copies stay, the
// paste tidying and privacy options, opening at login, the apps left out, and who reads images.

import AppKit
import PastilleKit

final class SettingsWindow: NSObject, NSWindowDelegate {
    private let controller: Controller
    private var window: NSWindow?
    var onChange: () -> Void = {}

    init(controller: Controller) { self.controller = controller }

    func show() {
        window?.close()
        let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 460, height: 400), styleMask: [.titled, .closable],
                         backing: .buffered, defer: false)
        w.title = controller.word("settings.title")
        w.isReleasedWhenClosed = false
        w.delegate = self
        w.contentView = content()
        w.center()
        window = w
        NSApp.activate(ignoringOtherApps: true)
        w.makeKeyAndOrderFront(nil)
    }

    private func content() -> NSView {
        let s = controller.settings
        let w = { (key: String) in self.controller.word(key) }
        // The window lives as long as the app: its controls may hold it strongly.
        let lang = popup([("en", "English"), ("fr", "Français")], selected: s.lang) { v in self.apply(rebuild: true) { $0.lang = v } }
        let shortcut = popup(openShortcuts.map { ($0, prettyShortcut($0)) }, selected: s.openShortcut) { v in
            self.apply { $0.openShortcut = v }
        }
        let keep = popup(keepDayChoices.map { (String($0), w("keep.\($0)")) }, selected: String(s.keepDays)) { v in
            self.apply { $0.keepDays = Int(v) ?? 0 }
        }
        let grid = NSGridView(views: [
            [label(w("settings.language")), lang],
            [label(w("settings.open")), shortcut],
            [label(w("settings.keep")), keep],
        ])
        grid.rowSpacing = 10
        grid.column(at: 0).xPlacement = .trailing

        let checks = [
            check(w("settings.cleanLinks"), s.cleanLinks) { on in self.apply { $0.cleanLinks = on } },
            check(w("settings.rejoinPdf"), s.rejoinPdf) { on in self.apply { $0.rejoinPdf = on } },
            check(w("settings.hideSecrets"), s.hideSecrets) { on in self.apply { $0.hideSecrets = on } },
            check(w("settings.openAtLogin"), s.openAtLogin) { on in self.apply { $0.openAtLogin = on } },
        ]
        var excluded: [NSView] = [heading(w("settings.excluded"))]
        if s.excludedApps.isEmpty {
            excluded.append(muted(w("settings.noExcluded").replacingOccurrences(of: "{mod}", with: "⌘")))
        }
        for app in s.excludedApps {
            let allow = Action(controller.word("settings.allow", ["app": app.name])) {
                self.apply(rebuild: true) { $0.excludedApps.removeAll { $0.bundle == app.bundle } }
            }
            actions.append(allow)
            excluded.append(allow.button)
        }
        let ocr = [heading(w("settings.ocr")), muted(w("ocr.vision"))]
        let stack = NSStackView(views: [grid] + checks + excluded + ocr)
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 10
        stack.edgeInsets = NSEdgeInsets(top: 20, left: 24, bottom: 20, right: 24)
        return stack
    }

    /// Saves a change; the window is drawn again when its words or its list change.
    private func apply(rebuild: Bool = false, _ change: (inout Settings) -> Void) {
        var next = controller.settings
        change(&next)
        controller.save(settings: next)
        onChange()
        if rebuild {
            window?.title = controller.word("settings.title")
            actions.removeAll()
            window?.contentView = content()
        }
    }

    // MARK: Controls

    private var actions: [Action] = []

    private func label(_ text: String) -> NSTextField { NSTextField(labelWithString: text) }

    private func heading(_ text: String) -> NSTextField {
        let f = NSTextField(labelWithString: text)
        f.font = .systemFont(ofSize: 13, weight: .semibold)
        return f
    }

    private func muted(_ text: String) -> NSTextField {
        let f = NSTextField(wrappingLabelWithString: text)
        f.textColor = .secondaryLabelColor
        f.preferredMaxLayoutWidth = 400
        return f
    }

    private func popup(_ options: [(String, String)], selected: String, _ onPick: @escaping (String) -> Void) -> NSPopUpButton {
        let p = NSPopUpButton()
        for (value, title) in options {
            p.addItem(withTitle: title)
            p.lastItem?.representedObject = value
        }
        p.selectItem(at: options.firstIndex { $0.0 == selected } ?? 0)
        let action = Action { [weak p] in if let v = p?.selectedItem?.representedObject as? String { onPick(v) } }
        actions.append(action)
        p.target = action
        p.action = #selector(Action.fire)
        return p
    }

    private func check(_ title: String, _ on: Bool, _ onToggle: @escaping (Bool) -> Void) -> NSButton {
        let b = NSButton(checkboxWithTitle: title, target: nil, action: nil)
        b.state = on ? .on : .off
        let action = Action { [weak b] in onToggle(b?.state == .on) }
        actions.append(action)
        b.target = action
        b.action = #selector(Action.fire)
        return b
    }

    /// A control's action as a closure: AppKit targets need an object.
    final class Action: NSObject {
        private let handler: () -> Void
        let button: NSButton

        init(_ title: String = "", _ handler: @escaping () -> Void) {
            self.handler = handler
            button = NSButton(title: title, target: nil, action: nil)
            super.init()
            button.bezelStyle = .inline
            button.target = self
            button.action = #selector(fire)
        }

        @objc func fire() { handler() }
    }
}
