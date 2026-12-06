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
    /// The images of a history that cannot be sealed: kept in memory, never written in clear.
    private var unsealedImages: [String: Data] = [:]
    /// A history was set aside this session: its images stay on disk with it, for the day it opens again.
    private var historySetAside = false

    /// ~/Library/Application Support/<bundle id>; a development build has its own folder.
    public static func defaultDir(bundle: String) -> URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(bundle)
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

    /// False when there is no key: the history and its images then live in memory only, for this
    /// session, and whatever was sealed before stays on disk untouched until the key is back.
    public var persists: Bool { sealer.hasKey }

    private var statePath: URL { dir.appendingPathComponent("state.json") }
    private var settingsPath: URL { dir.appendingPathComponent("settings.json") }

    /// The state as JSON; empty when nothing was saved yet. A file this key cannot open is set
    /// aside (state.json.unreadable, then -2, -3…) rather than overwritten; without a key, a sealed
    /// file is left where it is.
    public func loadState() -> String {
        guard let data = try? Data(contentsOf: statePath) else { return "" }
        if !persists && Sealer.isSealed(data) { return "" }
        do {
            return String(decoding: try Store.expand(try sealer.open(data)), as: UTF8.self)
        } catch {
            let aside = setAside(statePath)
            historySetAside = true
            Log.error("history unreadable (\(error)), kept aside as \(aside?.lastPathComponent ?? "nothing")")
            return ""
        }
    }

    /// Without a key, the history stays in memory: nothing is written.
    public func saveState(_ json: String) throws {
        guard persists else { return }
        try write(try sealer.seal(try Store.compress(Data(json.utf8))), to: statePath)
    }

    /// The history is compressed before it is sealed: text shrinks several times, sealed bytes never.
    static func compress(_ json: Data) throws -> Data {
        try (json as NSData).compressed(using: .lzfse) as Data
    }

    /// A history saved before compression is its JSON as is, and starts with "{".
    static func expand(_ data: Data) throws -> Data {
        if data.isEmpty || data.first == UInt8(ascii: "{") { return data }
        return try (data as NSData).decompressed(using: .lzfse) as Data
    }

    /// Moves a file under the first free name `<name>.unreadable`, `<name>.unreadable-2`…, so that
    /// one set aside before is never replaced.
    private func setAside(_ url: URL) -> URL? {
        let base = url.lastPathComponent + ".unreadable"
        var attempt = 1
        while attempt < 1000 {
            let name = attempt == 1 ? base : "\(base)-\(attempt)"
            let target = url.deletingLastPathComponent().appendingPathComponent(name)
            if !FileManager.default.fileExists(atPath: target.path) {
                return (try? FileManager.default.moveItem(at: url, to: target)).map { target }
            }
            attempt += 1
        }
        return nil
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
        guard persists else {
            unsealedImages[path.standardizedFileURL.path] = png
            return path.path
        }
        if !FileManager.default.fileExists(atPath: path.path) {
            try write(try sealer.seal(png), to: path)
        }
        return path.path
    }

    /// The PNG bytes of one of this folder's images, and of no other file.
    public func readPNG(path: String) throws -> Data {
        guard owns(path) else { throw StoreError.imageRefused(path) }
        if let png = unsealedImages[URL(fileURLWithPath: path).standardizedFileURL.path] { return png }
        return try sealer.open(Data(contentsOf: URL(fileURLWithPath: path)))
    }

    public func owns(_ path: String) -> Bool {
        URL(fileURLWithPath: path).deletingLastPathComponent().standardizedFileURL.path == imagesDir.standardizedFileURL.path
    }

    /// Deletes the images the history no longer refers to; returns how many.
    public func gcImages(keep: [String]) -> Int {
        let kept = Set(keep.map { URL(fileURLWithPath: $0).standardizedFileURL.path })
        let forgotten = unsealedImages.keys.filter { !kept.contains($0) }
        unsealedImages = unsealedImages.filter { kept.contains($0.key) }
        // Without a key the history on disk was never loaded: its sealed images wait for the key.
        guard persists, !historySetAside else { return forgotten.count }
        let files = (try? FileManager.default.contentsOfDirectory(at: imagesDir, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "png" && !kept.contains($0.standardizedFileURL.path) }
            .filter { (try? FileManager.default.removeItem(at: $0)) != nil }
            .count + forgotten.count
    }

    /// Atomic write: a temporary file, then a rename.
    private func write(_ data: Data, to url: URL) throws {
        try data.write(to: url, options: .atomic)
    }
}
