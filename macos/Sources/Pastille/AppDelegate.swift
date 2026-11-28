// SPDX-License-Identifier: MIT
// The app: a menu bar icon, the palette behind a global shortcut, the clipboard read a few times
// a second, and nothing else on screen.

import AppKit
import PastilleKit

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var controller: Controller!
    private var palette: Palette!
    private var status: StatusItem!
    private var settingsWindow: SettingsWindow!
    private var hotKey: HotKey!
    private var shortcut = ""
    private var timers: [Timer] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            controller = try makeController()
        } catch {
            Log.error("could not start: \(error)")
            NSApp.terminate(nil)
            return
        }
        palette = Palette(controller: controller)
        status = StatusItem(controller: controller)
        settingsWindow = SettingsWindow(controller: controller)
        hotKey = HotKey { [weak self] in self?.toggle() }
        status.onOpen = { [weak self] in self?.toggle() }
        status.onSettings = { [weak self] in self?.openSettings() }
        palette.onSettings = { [weak self] in self?.openSettings() }
        settingsWindow.onChange = { [weak self] in self?.applySettings() }
        controller.onChange = { [weak self] in
            guard let self, self.palette.isOpen else { return }
            self.palette.reload()
        }
        applySettings()
        timers = [
            Timer.scheduledTimer(withTimeInterval: 0.4, repeats: true) { [weak self] _ in self?.controller.poll() },
            Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
                if (try? self?.controller.engine.prune()) == true { self?.controller.saveNow() }
            },
        ]
        NSAppleEventManager.shared().setEventHandler(self, andSelector: #selector(openURL(_:reply:)),
                                                     forEventClass: AEEventClass(kInternetEventClass), andEventID: AEEventID(kAEGetURL))
        try? LoginAgent.apply(enabled: controller.settings.openAtLogin)
        if !CommandLine.arguments.contains("--hidden") { toggle() }
        Log.info("ready")
    }

    func applicationWillTerminate(_ notification: Notification) { controller?.saveNow() }

    private func makeController() throws -> Controller {
        guard let url = Bundle.main.url(forResource: "engine", withExtension: "js") else {
            throw EngineError.script("engine.js missing from the app")
        }
        let engine = try Engine(script: String(contentsOf: url, encoding: .utf8))
        let bundle = Bundle.main.bundleIdentifier ?? ownBundle
        let dir = Store.defaultDir(bundle: bundle)
        let key = bundle.hasSuffix("-dev") ? try Store.devKey(dir: dir) : Keychain.historyKey()
        let store = try Store(dir: dir, key: key)
        return try Controller(engine: engine, store: store)
    }

    private func applySettings() {
        if controller.settings.openShortcut != shortcut {
            shortcut = controller.settings.openShortcut
            hotKey.register(shortcut)
        }
        if palette.isOpen { palette.reload() }
    }

    private func toggle() {
        if palette.isOpen { palette.close() } else { palette.open(under: status.frame) }
    }

    private func openSettings() {
        palette.close()
        settingsWindow.show()
    }

    /// pastille://open shows the palette; pastille://search?q=… shows it on that search.
    @objc private func openURL(_ event: NSAppleEventDescriptor, reply: NSAppleEventDescriptor) {
        guard let text = event.paramDescriptor(forKeyword: keyDirectObject)?.stringValue,
              let url = URLComponents(string: text), url.scheme?.hasPrefix("pastille") == true else { return }
        let query = url.host == "search" ? url.queryItems?.first { $0.name == "q" }?.value ?? "" : ""
        palette.open(under: status.frame, query: query)
    }
}
