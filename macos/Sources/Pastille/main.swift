// SPDX-License-Identifier: MIT
// Pastille for macOS, native. `--register-login` writes the LaunchAgent and leaves; `--hidden`
// (as launchd starts it) stays in the menu bar without opening the palette.

import AppKit
import PastilleKit

if CommandLine.arguments.contains("--register-login") {
    do {
        try LoginAgent.apply(enabled: true, channel: .current)
        exit(0)
    } catch {
        Log.error("open at login: \(error)")
        exit(1)
    }
}

// One Pastille at a time: a second launch leaves the first in place.
let others = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? ownBundle)
    .filter { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }
if !others.isEmpty {
    Log.info("already running")
    exit(0)
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
