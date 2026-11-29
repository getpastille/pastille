import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

// These tests never show the palette nor give it the keyboard: keys go straight to the palette's
// code, and the panel, never ordered in, is drawn in memory only.

/// A palette over a small history, built but never shown, once the history is loaded.
@MainActor
func hiddenPalette(count: Int) throws -> (Palette, PaletteHost) {
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-keys-\(UUID().uuidString)")
    try realisticHistory(in: dir, count: count)
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    let deadline = Date().addingTimeInterval(5)
    while (try? host.view().rows.isEmpty) ?? true, Date() < deadline { spin(0.05) }
    let p = Palette(host: host, backend: backend)
    p.debugRender()
    return (p, host)
}

/// ⌘K, then ↓ ↓: the actions list draws the third action as chosen.
@MainActor @Test func arrowsMoveTheChosenActionInTheNativePalette() throws {
    let (p, host) = try hiddenPalette(count: 20)
    for press in [Press(key: "k", meta: true), Press(key: "ArrowDown"), Press(key: "ArrowDown")] {
        #expect(host.key(press))
        p.debugRender()
    }
    #expect(p.debugChosenAction == 2)
}

/// Typing in the ⌘K filter redraws the overlay without rebuilding it: a field rebuilt while it is
/// typed in loses the keyboard, and only the first letter went in.
@MainActor @Test func theCommandKFilterIsKeptWhileItIsTypedIn() throws {
    let (p, host) = try hiddenPalette(count: 20)
    #expect(host.key(Press(key: "k", meta: true)))
    p.debugRender()
    let before = try #require(p.debugOverlayContent)
    host.setOverlayQuery("c")
    p.debugRender()
    host.setOverlayQuery("co")
    p.debugRender()
    #expect(p.debugOverlayContent === before)
}

/// The same for the ⌘E editor.
@MainActor @Test func theEditorIsKeptWhileItIsTypedIn() throws {
    let (p, host) = try hiddenPalette(count: 3)
    #expect(host.key(Press(key: "ArrowDown")))
    #expect(host.key(Press(key: "e", meta: true)))
    p.debugRender()
    let before = try #require(p.debugOverlayContent)
    host.setOverlayQuery("changed")
    p.debugRender()
    #expect(p.debugOverlayContent === before)
}

/// ⌘Y on a tall capture: the image fits the palette, which keeps its size.
@MainActor @Test func aLargeImagePreviewKeepsThePaletteSize() throws {
    let (p, host) = try hiddenPalette(count: 1)
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1600, pixelsHigh: 3000, bitsPerSample: 8, samplesPerPixel: 4,
                               hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let png = try #require(rep.representation(using: .png, properties: [:]))
    let path = try #require(try host.view().rows.compactMap { if case .item(let i) = $0 { return i.imagePath } else { return nil } }.first)
    try png.write(to: URL(fileURLWithPath: path))
    #expect(host.key(Press(key: "y", meta: true)))
    p.debugRender()
    p.panel.contentView?.layoutSubtreeIfNeeded()
    p.panel.layoutIfNeeded()
    #expect(p.panel.frame.size == Palette.size)
}
