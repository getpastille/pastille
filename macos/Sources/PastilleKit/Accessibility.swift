// SPDX-License-Identifier: MIT
// The Accessibility permission: Pastille pastes by pressing ⌘V in the app that was in front, and
// reads that app's window title to say where a copy came from.

import AppKit
import ApplicationServices

public enum Accessibility {
    /// Whether macOS lets Pastille press keys in other apps. Asks nothing, shows nothing.
    public static var trusted: Bool { AXIsProcessTrusted() }

    public static func openSettings() {
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility") {
            NSWorkspace.shared.open(url)
        }
    }

    /// The title of the app's focused window, when allowed.
    public static func windowTitle(pid: pid_t) -> String? {
        guard trusted else { return nil }
        let app = AXUIElementCreateApplication(pid)
        var window: CFTypeRef?
        guard AXUIElementCopyAttributeValue(app, kAXFocusedWindowAttribute as CFString, &window) == .success,
              let window else { return nil }
        var title: CFTypeRef?
        // The focused window attribute is always an AXUIElement.
        guard AXUIElementCopyAttributeValue(window as! AXUIElement, kAXTitleAttribute as CFString, &title) == .success else { return nil }
        let text = (title as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        return text?.isEmpty == false ? text : nil
    }

    /// Presses ⌘V in the app in front.
    public static func pressPaste() throws {
        guard trusted else { throw PasteError.notTrusted }
        let source = CGEventSource(stateID: .combinedSessionState)
        let v: CGKeyCode = 9
        for down in [true, false] {
            let event = CGEvent(keyboardEventSource: source, virtualKey: v, keyDown: down)
            event?.flags = .maskCommand
            event?.post(tap: .cgAnnotatedSessionEventTap)
        }
    }
}
