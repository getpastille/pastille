// SPDX-License-Identifier: MIT
// The app: a menu bar icon, the palette behind a global shortcut, the clipboard read a few times
// a second, and nothing else on screen. The palette's behaviour is the web palette's code, run by
// JavaScriptCore; Swift draws it and does what it asks of the system.

import AppKit
import PastilleKit

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var backend: Backend!
    private var host: PaletteHost!
    private var palette: Palette!
    private var status: StatusItem!
    private var settingsWindow: SettingsWindow!
    private var hotKey: HotKey!
    private var shortcut = ""
    private var poller: Timer?

    /// The history key is read away from the main thread: macOS may ask for the keychain, and the
    /// app must not freeze while the question waits for an answer.
    func applicationDidFinishLaunching(_ notification: Notification) {
        let bundle = Bundle.main.bundleIdentifier ?? ownBundle
        let dir = Store.defaultDir(bundle: bundle)
        DispatchQueue.global(qos: .userInitiated).async {
            let key = bundle.hasSuffix("-dev") ? try? Store.devKey(dir: dir) : Keychain.historyKey()
            DispatchQueue.main.async {
                do {
                    try self.start(dir: dir, key: key)
                } catch {
                    Log.error("could not start: \(error)")
                    NSApp.terminate(nil)
                }
            }
        }
    }

    private func start(dir: URL, key: Data?) throws {
        backend = try Backend(store: Store(dir: dir, key: key))
        guard let script = Bundle.main.url(forResource: "engine", withExtension: "js") else {
            throw HostError.script("engine.js missing from the app")
        }
        host = try PaletteHost(script: String(contentsOf: script, encoding: .utf8), backend: backend)
        backend.host = host
        palette = Palette(host: host, backend: backend)
        status = StatusItem(backend: backend)
        settingsWindow = SettingsWindow(host: host)
        hotKey = HotKey { [weak self] in self?.toggle() }

        backend.onRedraw = { [weak self] in self?.palette.setNeedsRender() }
        backend.onHide = { [weak self] in self?.palette.close() }
        backend.onPasted = { [weak self] in self?.status.showPasted() }
        backend.onSettings = { [weak self] in self?.apply($0) }
        status.onOpen = { [weak self] in self?.toggle() }
        status.onSettings = { [weak self] in self?.openSettings() }
        palette.onSettings = { [weak self] in self?.openSettings() }
        settingsWindow.onChange = { [weak self] in self?.palette.setNeedsRender() }

        apply(backend.settings)
        host.start()
        poller = Timer.scheduledTimer(withTimeInterval: 0.4, repeats: true) { [weak self] _ in self?.backend.poll() }
        NSAppleEventManager.shared().setEventHandler(self, andSelector: #selector(openURL(_:reply:)),
                                                     forEventClass: AEEventClass(kInternetEventClass), andEventID: AEEventID(kAEGetURL))
        try? LoginAgent.apply(enabled: backend.settings.openAtLogin)
        if !CommandLine.arguments.contains("--hidden") { toggle() }
        Log.info("ready")
    }

    /// What acts outside the palette: the shortcut that opens it.
    private func apply(_ settings: Settings) {
        guard settings.openShortcut != shortcut else { return }
        shortcut = settings.openShortcut
        hotKey.register(shortcut)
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
        palette.open(under: status.frame)
        if url.host == "search", let q = url.queryItems?.first(where: { $0.name == "q" })?.value {
            host.emit("search", ["q": q])
        }
    }
}
