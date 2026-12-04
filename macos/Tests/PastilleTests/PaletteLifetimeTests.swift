import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

/// The bundled palette script (macos/scripts/bundle-engine.sh), as the app ships it.
func paletteScript() throws -> String {
    let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("build/engine.js")
    return try String(contentsOf: url, encoding: .utf8)
}

@MainActor
func spin(_ seconds: Double) { RunLoop.main.run(until: Date().addingTimeInterval(seconds)) }

/// A closed palette must cost nothing: once let go, its window and every view go with it.
/// Shown far off the visible screen, so the test never draws anything a person can see.
@MainActor @Test func aPaletteLetGoAfterClosingLeavesNoWindowNorViewBehind() throws {
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-life-\(UUID().uuidString)")
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    spin(0.2)

    weak var panel: NSPanel?
    weak var palette: Palette?
    try autoreleasepool {
        let p = Palette(host: host, backend: backend)
        palette = p
        panel = p.panel
        p.panel.setFrameOrigin(NSPoint(x: -20_000, y: -20_000))
        p.present()
        spin(0.2)
        #expect(p.isOpen)
        p.close()
        spin(0.2)
        _ = try #require(panel)
    }
    spin(0.5)
    #expect(palette == nil, "the palette object is let go")
    #expect(panel == nil, "its window is let go too, with its views")
}

/// The same with a real history: rows, images, sections drawn, then everything let go.
@MainActor @Test func aPaletteWithAFullListIsLetGoWhole() throws {
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-life-\(UUID().uuidString)")
    try realisticHistory(in: dir)
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    spin(0.3)
    weak var palette: Palette?
    weak var panel: NSPanel?
    weak var list: NSView?
    weak var content: NSView?
    autoreleasepool {
        let p = Palette(host: host, backend: backend)
        palette = p
        panel = p.panel
        content = p.panel.contentView
        list = p.debugList
        p.panel.setFrameOrigin(NSPoint(x: -20_000, y: -20_000))
        p.present()
        spin(0.4)
        p.close()
    }
    spin(0.5)
    #expect(palette == nil, "palette")
    #expect(content == nil, "content view")
    #expect(list == nil, "list")
    #expect(panel == nil, "panel")
}

/// ⌘K → Export the board and Import a board go through the folder the person picks; cancelled,
/// nothing is written or read (TASK-37).
@MainActor @Test func theBackendExportsAndImportsABoardThroughTheFolderPicked() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-export-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let backend = try Backend(store: Store(dir: dir.appendingPathComponent("store"), key: nil))
    var picked: URL? = dir
    backend.pickFolder = { _, _, done in done(picked) }
    var answer: Any??
    let files: [[String: Any]] = [["name": "board.json", "text": "{}"]]
    backend.invoke("export_board", args: ["folder": "Work", "files": files, "images": [[String: Any]]()]) { answer = try? $0.get() }
    #expect(answer as? String == dir.appendingPathComponent("Work").path)
    picked = dir.appendingPathComponent("Work")
    backend.invoke("import_board", args: [:]) { answer = try? $0.get() }
    #expect((answer as? [String: Any])?["json"] as? String == "{}")
    picked = nil
    backend.invoke("export_board", args: ["folder": "Other", "files": files, "images": [[String: Any]]()]) { answer = try? $0.get() }
    #expect(answer! == nil)
    #expect(!FileManager.default.fileExists(atPath: dir.appendingPathComponent("Other").path))
}
