// SPDX-License-Identifier: MIT
// Updates, by Sparkle: the feed is the latest GitHub release's appcast.xml, and an update is
// installed only if its EdDSA signature matches the key in Info.plist. Sparkle asks, on the second
// launch, whether to look for updates on its own; the settings window can change that answer.
// The App Store build (-DAPP_STORE) carries no Sparkle: the App Store updates it.

import AppKit

/// What the menu and the settings window ask of updates.
protocol Updating: AnyObject {
    func checkNow()
    var automaticChecks: Bool { get set }
}

#if !APP_STORE
import PastilleKit
import Sparkle

final class Updater: NSObject, Updating, SPUStandardUserDriverDelegate {
    private var controller: SPUStandardUpdaterController?

    /// nil when this build does not update (the dev app, `swift run`).
    static func make(bundle: Bundle = .main) -> Updater? {
        guard UpdatePolicy.enabled(info: bundle.infoDictionary ?? [:], bundle: bundle.bundleIdentifier ?? "") else { return nil }
        let updater = Updater()
        updater.controller = SPUStandardUpdaterController(startingUpdater: true, updaterDelegate: nil, userDriverDelegate: updater)
        return updater
    }

    func checkNow() {
        NSApp.activate(ignoringOtherApps: true)
        controller?.checkForUpdates(nil)
    }

    var automaticChecks: Bool {
        get { controller?.updater.automaticallyChecksForUpdates ?? false }
        set { controller?.updater.automaticallyChecksForUpdates = newValue }
    }

    // MARK: SPUStandardUserDriverDelegate

    /// Pastille lives in the menu bar: an update found in the background is brought to the front,
    /// or its window would wait unseen behind the other apps.
    var supportsGentleScheduledUpdateReminders: Bool { true }

    func standardUserDriverWillHandleShowingUpdate(_ handleShowingUpdate: Bool, forUpdate update: SUAppcastItem, state: SPUUserUpdateState) {
        if handleShowingUpdate { NSApp.activate(ignoringOtherApps: true) }
    }
}
#endif
