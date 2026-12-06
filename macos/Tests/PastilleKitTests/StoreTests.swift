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

@Test func theImagesOfAHistorySetAsideStayOnDisk() throws {
    let dir = tempDir("aside-images")
    let first = try Store(dir: dir, key: Data(repeating: 3, count: 32))
    let path = try first.savePNG(hash: "abc", png: Data("PNGDATA".utf8))
    try first.saveState("{}")
    let other = try Store(dir: dir, key: Data(repeating: 4, count: 32))
    #expect(other.loadState() == "")
    _ = other.gcImages(keep: [])
    #expect(FileManager.default.fileExists(atPath: path))
}

@Test func withoutAKeyTheHistoryAndItsImagesNeverReachTheDisk() throws {
    let dir = tempDir("nokey")
    let store = try Store(dir: dir, key: nil)
    #expect(!store.persists)
    try store.saveState(#"{"items":[{"text":"private"}]}"#)
    #expect(!FileManager.default.fileExists(atPath: dir.appendingPathComponent("state.json").path))
    let path = try store.savePNG(hash: "abc", png: Data("PNGDATA".utf8))
    #expect(!FileManager.default.fileExists(atPath: path))
    #expect(try store.readPNG(path: path) == Data("PNGDATA".utf8))
    #expect(store.gcImages(keep: []) == 1)
    #expect(throws: (any Error).self) { try store.readPNG(path: path) }
}

@Test func withoutAKeyASealedHistoryIsLeftExactlyWhereItIs() throws {
    let dir = tempDir("nokey-sealed")
    try Store(dir: dir, key: Data(repeating: 3, count: 32)).saveState(#"{"items":[{"text":"kept"}]}"#)
    let before = try Data(contentsOf: dir.appendingPathComponent("state.json"))
    let locked = try Store(dir: dir, key: nil)
    #expect(locked.loadState() == "")
    try locked.saveState(#"{"items":[]}"#)
    #expect(try Data(contentsOf: dir.appendingPathComponent("state.json")) == before)
    #expect(!FileManager.default.fileExists(atPath: dir.appendingPathComponent("state.json.unreadable").path))
    #expect(try Store(dir: dir, key: Data(repeating: 3, count: 32)).loadState() == #"{"items":[{"text":"kept"}]}"#)
}

@Test func withoutAKeyTheSealedImagesStayOnDiskForWhenItIsBack() throws {
    let dir = tempDir("nokey-images")
    let key = Data(repeating: 3, count: 32)
    let sealed = try Store(dir: dir, key: key).savePNG(hash: "sealed", png: Data("PNGDATA".utf8))
    let locked = try Store(dir: dir, key: nil)
    let inMemory = try locked.savePNG(hash: "memory", png: Data("PNGDATA".utf8))
    #expect(locked.gcImages(keep: []) == 1)
    #expect(FileManager.default.fileExists(atPath: sealed))
    #expect(throws: (any Error).self) { try locked.readPNG(path: inMemory) }
    #expect(try Store(dir: dir, key: key).readPNG(path: sealed) == Data("PNGDATA".utf8))
}

@Test func aHistorySetAsideIsNeverReplacedByTheNextOne() throws {
    let dir = tempDir("aside-twice")
    try Store(dir: dir, key: Data(repeating: 3, count: 32)).saveState(#"{"first":true}"#)
    let second = try Store(dir: dir, key: Data(repeating: 4, count: 32))
    #expect(second.loadState() == "")
    try second.saveState(#"{"second":true}"#)
    #expect(try Store(dir: dir, key: Data(repeating: 5, count: 32)).loadState() == "")
    let asides = try FileManager.default.contentsOfDirectory(atPath: dir.path).filter { $0.hasPrefix("state.json.unreadable") }
    #expect(asides.count == 2)
    let opened = asides.compactMap { name in
        [3, 4].lazy.compactMap { byte in
            try? Store.expand(Sealer(key: Data(repeating: UInt8(byte), count: 32)).open(Data(contentsOf: dir.appendingPathComponent(name))))
        }.first.map { String(decoding: $0, as: UTF8.self) }
    }
    #expect(Set(opened) == [#"{"first":true}"#, #"{"second":true}"#])
}

@Test func aDamagedHistoryIsSetAsideAndTheNextSaveNeverReplacesIt() throws {
    let dir = tempDir("damaged")
    let key = Data(repeating: 6, count: 32)
    try Store(dir: dir, key: key).saveState(#"{"items":[{"text":"before the damage"}]}"#)
    let state = dir.appendingPathComponent("state.json")
    let sealed = try Data(contentsOf: state)
    try sealed.prefix(sealed.count - 9).write(to: state)
    let relaunched = try Store(dir: dir, key: key)
    #expect(relaunched.loadState() == "")
    try relaunched.saveState(#"{"items":[{"text":"after"}]}"#)
    let aside = try Data(contentsOf: dir.appendingPathComponent("state.json.unreadable"))
    #expect(aside == sealed.prefix(sealed.count - 9), "the damaged bytes are kept as they were")
    #expect(try Store(dir: dir, key: key).loadState() == #"{"items":[{"text":"after"}]}"#)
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


@Test func theHistoryIsCompressedBeforeItIsSealed() throws {
    // Text compresses well, sealed bytes never do: compressed first, a history of 1,000 copies
    // takes a fraction of its JSON on disk.
    let key = Data(repeating: 3, count: 32)
    let items = (0..<1000).map { i in
        #"{"id":"\#(UUID().uuidString)","kind":"text","text":"meeting notes \#(i) deploy the release to the cluster","hash":"\#(i)","createdAt":\#(1_700_000_000_000 + i)}"#
    }
    let json = #"{"items":[\#(items.joined(separator: ","))],"boards":[]}"#
    let dir = tempDir("compressed")
    try Store(dir: dir, key: key).saveState(json)
    let size = try Data(contentsOf: dir.appendingPathComponent("state.json")).count
    #expect(size * 2 < json.utf8.count, "\(size) bytes on disk for \(json.utf8.count) of JSON")
    #expect(try Store(dir: dir, key: key).loadState() == json)
}

@Test func aHistorySavedBeforeCompressionStillLoads() throws {
    let key = Data(repeating: 3, count: 32)
    let dir = tempDir("uncompressed")
    let plain = #"{"items":[{"text":"from 0.6"}]}"#
    try Sealer(key: key).seal(Data(plain.utf8)).write(to: dir.appendingPathComponent("state.json"))
    #expect(try Store(dir: dir, key: key).loadState() == plain)
}
