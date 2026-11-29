// SPDX-License-Identifier: MIT
// Where Pastille keeps its things, the same files as the Rust app's so that the history carries
// over: <app data>/state.json (sealed), images/<hash>.png (sealed), settings.json (plain).

import Foundation
import Security

public enum StoreError: Error {
    case imageRefused(String)
}

public final class Store {
    public let dir: URL
    public let imagesDir: URL
    private let sealer: Sealer

    /// ~/Library/Application Support/<bundle id>; a development build has its own folder.
    public static func defaultDir(bundle: String) -> URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(bundle)
    }

    /// The bundle identifier of the app's first name, Clipdeck, whose folder held the history.
    public static let legacyBundle = "io.github.perloudo.clipdeck"

    /// Moves the folder of the app's first name to `dir`, once: only when it exists and `dir` does
    /// not, so a history already under the new name is never replaced. True when it moved.
    public static func adopt(_ legacy: URL, into dir: URL) -> Bool {
        let files = FileManager.default
        guard files.fileExists(atPath: legacy.path), !files.fileExists(atPath: dir.path) else { return false }
        do {
            try files.createDirectory(at: dir.deletingLastPathComponent(), withIntermediateDirectories: true)
            try files.moveItem(at: legacy, to: dir)
            Log.info("history moved from \(legacy.lastPathComponent) to \(dir.lastPathComponent)")
            return true
        } catch {
            Log.error("history not moved from \(legacy.path): \(error)")
            return false
        }
    }

    /// After `adopt`: the history names its images by their full path, so the paths under the old
    /// folder now point into this one.
    public func rehomeImages(from legacy: URL) throws {
        let state = loadState()
        let old = legacy.appendingPathComponent("images").path + "/"
        guard state.contains(old) else { return }
        try saveState(state.replacingOccurrences(of: old, with: imagesDir.path + "/"))
    }

    /// A development build keeps its key in a file next to its own history: rebuilding it many
    /// times then never asks for the keychain. Never used by a released build.
    public static func devKey(dir: URL) throws -> Data {
        let file = dir.appendingPathComponent("dev.key")
        if let hex = try? String(contentsOf: file, encoding: .utf8), let key = Hex.decode(hex), key.count == 32 { return key }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, 32, &bytes) == errSecSuccess else { throw SealError.noKey }
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try Hex.encode(Data(bytes)).write(to: file, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
        return Data(bytes)
    }

    public init(dir: URL, key: Data?) throws {
        self.dir = dir
        self.imagesDir = dir.appendingPathComponent("images")
        self.sealer = Sealer(key: key)
        try FileManager.default.createDirectory(at: imagesDir, withIntermediateDirectories: true)
    }

    private var statePath: URL { dir.appendingPathComponent("state.json") }
    private var settingsPath: URL { dir.appendingPathComponent("settings.json") }

    /// The state as JSON; empty when nothing was saved yet. A file this key cannot open is set
    /// aside (state.json.unreadable) rather than overwritten.
    public func loadState() -> String {
        guard let data = try? Data(contentsOf: statePath) else { return "" }
        do {
            return String(decoding: try sealer.open(data), as: UTF8.self)
        } catch {
            Log.error("history unreadable (\(error)), kept aside as state.json.unreadable")
            let aside = dir.appendingPathComponent("state.json.unreadable")
            try? FileManager.default.removeItem(at: aside)
            try? FileManager.default.moveItem(at: statePath, to: aside)
            return ""
        }
    }

    public func saveState(_ json: String) throws {
        try write(try sealer.seal(Data(json.utf8)), to: statePath)
    }

    public func loadSettings() -> String {
        (try? String(contentsOf: settingsPath, encoding: .utf8)) ?? ""
    }

    public func saveSettings(_ json: String) throws {
        try write(Data(json.utf8), to: settingsPath)
    }

    /// Writes an image under its hash, sealed; an image already there is kept.
    public func savePNG(hash: String, png: Data) throws -> String {
        let path = imagesDir.appendingPathComponent("\(hash).png")
        if !FileManager.default.fileExists(atPath: path.path) {
            try write(try sealer.seal(png), to: path)
        }
        return path.path
    }

    /// The PNG bytes of one of this folder's images, and of no other file.
    public func readPNG(path: String) throws -> Data {
        guard owns(path) else { throw StoreError.imageRefused(path) }
        return try sealer.open(Data(contentsOf: URL(fileURLWithPath: path)))
    }

    public func owns(_ path: String) -> Bool {
        URL(fileURLWithPath: path).deletingLastPathComponent().standardizedFileURL.path == imagesDir.standardizedFileURL.path
    }

    /// Deletes the images the history no longer refers to; returns how many.
    public func gcImages(keep: [String]) -> Int {
        let kept = Set(keep.map { URL(fileURLWithPath: $0).standardizedFileURL.path })
        let files = (try? FileManager.default.contentsOfDirectory(at: imagesDir, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "png" && !kept.contains($0.standardizedFileURL.path) }
            .filter { (try? FileManager.default.removeItem(at: $0)) != nil }
            .count
    }

    /// Atomic write: a temporary file, then a rename.
    private func write(_ data: Data, to url: URL) throws {
        try data.write(to: url, options: .atomic)
    }
}
