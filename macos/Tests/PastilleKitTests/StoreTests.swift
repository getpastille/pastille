import Foundation
import Testing
@testable import PastilleKit

func tempDir(_ name: String) -> URL {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-\(name)-\(UUID().uuidString)")
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
}

@Test func theHistoryIsSavedSealedAndLoadsAgain() throws {
    let dir = tempDir("state")
    let store = try Store(dir: dir, key: Data(repeating: 3, count: 32))
    #expect(store.loadState() == "")
    try store.saveState(#"{"items":[{"text":"private"}]}"#)
    let raw = try Data(contentsOf: dir.appendingPathComponent("state.json"))
    #expect(raw.range(of: Data("private".utf8)) == nil)
    #expect(try Store(dir: dir, key: Data(repeating: 3, count: 32)).loadState() == #"{"items":[{"text":"private"}]}"#)
}

@Test func aHistoryThisKeyCannotOpenIsSetAsideNotLost() throws {
    let dir = tempDir("aside")
    try Store(dir: dir, key: Data(repeating: 3, count: 32)).saveState("{}")
    #expect(try Store(dir: dir, key: Data(repeating: 4, count: 32)).loadState() == "")
    #expect(FileManager.default.fileExists(atPath: dir.appendingPathComponent("state.json.unreadable").path))
}

@Test func imagesAreKeptByHashSealedAndOnlyFromTheirFolder() throws {
    let dir = tempDir("images")
    let store = try Store(dir: dir, key: Data(repeating: 5, count: 32))
    let path = try store.savePNG(hash: "abc", png: Data("PNGDATA".utf8))
    #expect(path == dir.appendingPathComponent("images/abc.png").path)
    #expect(try store.readPNG(path: path) == Data("PNGDATA".utf8))
    #expect(throws: (any Error).self) { try store.readPNG(path: "/etc/hosts") }
    #expect(store.gcImages(keep: []) == 1)
    #expect(!FileManager.default.fileExists(atPath: path))
}

@Test func settingsAreReadAndWrittenAsTheRustAppDoes() throws {
    let dir = tempDir("settings")
    let store = try Store(dir: dir, key: nil)
    #expect(store.loadSettings() == "")
    try store.saveSettings(#"{"lang":"fr"}"#)
    #expect(store.loadSettings() == #"{"lang":"fr"}"#)
}

@Test func keysGoInTheKeychainAsHex() {
    let key = Data([0, 1, 0xab, 0xff])
    #expect(Hex.encode(key) == "0001abff")
    #expect(Hex.decode("0001abff") == key)
    #expect(Hex.decode("zz") == nil)
    #expect(Hex.decode("abc") == nil)
}

@Test func aDevelopmentBuildKeepsOneKeyInAPrivateFile() throws {
    let dir = tempDir("devkey")
    let key = try Store.devKey(dir: dir)
    let again = try Store.devKey(dir: dir)
    #expect(key.count == 32 && again == key)
    let mode = try FileManager.default.attributesOfItem(atPath: dir.appendingPathComponent("dev.key").path)[.posixPermissions] as? Int
    #expect(mode == 0o600)
}

@Test func theHistoryOfTheAppsFirstNameMovesToPastilleWithItsImages() throws {
    let legacy = tempDir("legacy")
    let key = Data(repeating: 6, count: 32)
    let old = try Store(dir: legacy, key: key)
    let image = try old.savePNG(hash: "abc", png: Data("PNGDATA".utf8))
    try old.saveState(#"{"items":[{"kind":"image","imagePath":"\#(image)"}]}"#)
    try old.saveSettings(#"{"lang":"fr"}"#)
    let dir = tempDir("renamed").appendingPathComponent("io.github.perloudo.pastille")

    #expect(Store.adopt(legacy, into: dir))
    #expect(!FileManager.default.fileExists(atPath: legacy.path))
    let store = try Store(dir: dir, key: key)
    try store.rehomeImages(from: legacy)
    let moved = dir.appendingPathComponent("images/abc.png").path
    #expect(store.loadState() == #"{"items":[{"kind":"image","imagePath":"\#(moved)"}]}"#)
    #expect(try store.readPNG(path: moved) == Data("PNGDATA".utf8))
    #expect(store.loadSettings() == #"{"lang":"fr"}"#)
}

@Test func aHistoryAlreadyUnderTheNewNameIsNeverReplaced() throws {
    let legacy = tempDir("legacy-kept")
    let dir = tempDir("already")
    try Store(dir: dir, key: Data(repeating: 7, count: 32)).saveState("{}")
    #expect(!Store.adopt(legacy, into: dir))
    #expect(FileManager.default.fileExists(atPath: legacy.path))
    #expect(!Store.adopt(tempDir("none").appendingPathComponent("missing"), into: tempDir("fresh").appendingPathComponent("new")))
}
