// SPDX-License-Identifier: MIT
// The Accessibility permission: Pastille pastes by pressing ⌘V in the app that was in front, and
// reads that app's window title to say where a copy came from.

import AppKit
import ApplicationServices

public enum Accessibility {
    /// Whether macOS lets Pastille press keys in other apps. Asks nothing, shows nothing.
    public static var trusted: Bool { AXIsProcessTrusted() }

    /// Asks for the permission, then shows it in System Settings. An entry left by an earlier build,
    /// signed differently, still shows as allowed there but no longer applies, and turning it on
    /// changes nothing: while Pastille is not allowed, its entry is removed first, so the one the
    /// person turns on is this build's. Nothing is lost: an entry that worked would have allowed it.
    public static func request(channel: Channel, bundle: String? = Bundle.main.bundleIdentifier) {
        if !trusted, forgetsStaleEntry(on: channel), let bundle { forget(bundle) }
        let prompt = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
        _ = AXIsProcessTrustedWithOptions(prompt)
        openSettings()
    }

    /// Only outside the sandbox: tccutil is another program, and the sandbox keeps it from the
    /// privacy database. There a stale entry is removed by the person, in System Settings.
    public static func forgetsStaleEntry(on channel: Channel) -> Bool {
        switch channel {
        case .github: true
        case .appStore: false
        }
    }

    /// `tccutil reset Accessibility <bundle>`: removes this app's entry, and only its own.
    static func forgetArguments(_ bundle: String) -> [String] { ["reset", "Accessibility", bundle] }

    private static func forget(_ bundle: String) {
        let tccutil = Process()
        tccutil.executableURL = URL(fileURLWithPath: "/usr/bin/tccutil")
        tccutil.arguments = forgetArguments(bundle)
        do {
            try tccutil.run()
            tccutil.waitUntilExit()
            if tccutil.terminationStatus != 0 { Log.error("tccutil reset failed: \(tccutil.terminationStatus)") }
        } catch {
            Log.error("tccutil reset not run: \(error)")
        }
    }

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

    /// Presses ⌘V in the app in front, marked as Pastille's own so the paste key's tap lets it through.
    public static func pressPaste() throws {
        guard trusted else { throw PasteError.notTrusted }
        let source = CGEventSource(stateID: .combinedSessionState)
        let v: CGKeyCode = 9
        for down in [true, false] {
            let event = CGEvent(keyboardEventSource: source, virtualKey: v, keyDown: down)
            event?.flags = .maskCommand
            event?.setIntegerValueField(.eventSourceUserData, value: PasteKeyTap.ownMark)
            event?.post(tap: .cgAnnotatedSessionEventTap)
        }
    }
}
