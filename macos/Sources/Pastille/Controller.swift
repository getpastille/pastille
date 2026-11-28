// SPDX-License-Identifier: MIT
// What the app does between the clipboard, the history and the palette: it records copies,
// keeps the history saved, reads images, and pastes.

import AppKit
import PastilleKit

final class Controller {
    let engine: Engine
    let store: Store
    let clipboard = Clipboard()
    private(set) var settings: Settings
    var onChange: () -> Void = {}
    /// The palette asks the user for the Accessibility permission.
    var onNeedsAccess: () -> Void = {}

    private var lastChange: Int
    private var saveWork: DispatchWorkItem?
    private let ocrQueue = DispatchQueue(label: "pastille.ocr", qos: .utility)
    private var thumbnails = NSCache<NSString, NSImage>()

    init(engine: Engine, store: Store) throws {
        self.engine = engine
        self.store = store
        var raw = store.loadSettings()
        if raw.isEmpty { raw = #"{"lang":"\#(Controller.systemLang())"}"# }
        try engine.load(stateJSON: store.loadState(), settingsJSON: raw)
        settings = try Settings.decode(try engine.settingsJSON())
        lastChange = clipboard.changeCount
        _ = try? engine.prune()
        readUnreadImages()
    }

    /// French when it comes first in the system's languages, English otherwise.
    static func systemLang() -> String {
        Locale.preferredLanguages.first?.hasPrefix("fr") == true ? "fr" : "en"
    }

    func word(_ key: String, _ vars: [String: Any] = [:]) -> String { engine.word(key, vars) }

    // MARK: Recording

    /// Called a few times a second: records what was copied since.
    func poll() {
        let change = clipboard.changeCount
        guard change != lastChange else { return }
        lastChange = change
        let snapshot = clipboard.snapshot()
        if isOwn(snapshot) || settings.captureRules.paused(at: Date()) || refusal(snapshot, settings.captureRules) != nil {
            return
        }
        guard var clip = clipboard.read(snapshot, saveImage: { [store] hash, png in
            do { return try store.savePNG(hash: hash, png: png) } catch {
                Log.error("image not kept: \(error)")
                return nil
            }
        }) else { return }
        clip.copiedAt = (Date().timeIntervalSince1970 * 1000).rounded()
        do {
            let json = String(decoding: try JSONEncoder().encode(clip), as: UTF8.self)
            if let id = try engine.addClip(json: json, id: UUID().uuidString), let path = clip.imagePath {
                read(id: id, path: path)
            }
            changed()
        } catch {
            Log.error("copy not kept: \(error)")
        }
    }

    // MARK: Images

    private func readUnreadImages() {
        for image in (try? engine.unread()) ?? [] { read(id: image.id, path: image.imagePath) }
    }

    private func read(id: String, path: String) {
        ocrQueue.async { [weak self] in
            guard let self, let png = try? self.store.readPNG(path: path) else { return }
            let text = OCR.text(png: png)
            DispatchQueue.main.async {
                try? self.engine.setOcr(id: id, text: text)
                self.changed()
            }
        }
    }

    func thumbnail(_ path: String) -> NSImage? {
        if let cached = thumbnails.object(forKey: path as NSString) { return cached }
        guard let data = try? store.readPNG(path: path), let image = NSImage(data: data) else { return nil }
        thumbnails.setObject(image, forKey: path as NSString)
        return image
    }

    // MARK: History

    func rows(_ query: String) -> [Row] {
        _ = try? engine.prune()
        return (try? engine.rows(query: query)) ?? []
    }

    func remove(_ id: String) { try? engine.remove(id: id); changed() }
    func toggleKeep(_ id: String) { try? engine.toggleKeep(id: id); changed() }

    /// Puts the copy on the clipboard and presses ⌘V in the app in front; false when Pastille may
    /// not press keys yet (the copy is then only on the clipboard).
    @discardableResult
    func paste(_ id: String, original: Bool, press: Bool = true) -> Bool {
        do {
            guard let content = try engine.paste(id: id, original: original) else { return false }
            let image = content.imagePath.flatMap { try? store.readPNG(path: $0) }
            try clipboard.write(content, image: image)
            lastChange = clipboard.changeCount
            changed()
            guard press else { return true }
            guard Accessibility.trusted else { return false }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
                do { try Accessibility.pressPaste() } catch { Log.error("simulated paste failed: \(error)") }
            }
            return true
        } catch {
            Log.error("paste failed: \(error)")
            return false
        }
    }

    // MARK: Settings

    func save(settings next: Settings) {
        do {
            settings = try Settings.decode(try engine.setSettings(json: next.json()))
            try store.saveSettings(settings.json())
            try LoginAgent.apply(enabled: settings.openAtLogin)
        } catch {
            Log.error("settings not saved: \(error)")
        }
        changed()
    }

    func togglePause() {
        var next = settings
        let now = Date().timeIntervalSince1970 * 1000
        next.pausedUntil = settings.pausedUntil > now ? 0 : now + 3_600_000
        save(settings: next)
    }

    var paused: Bool { settings.captureRules.paused(at: Date()) }

    // MARK: Saving

    private func changed() {
        onChange()
        saveWork?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.saveNow() }
        saveWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: work)
    }

    func saveNow() {
        do {
            try store.saveState(try engine.stateJSON())
            _ = store.gcImages(keep: try engine.images())
        } catch {
            Log.error("history not saved: \(error)")
        }
    }
}
