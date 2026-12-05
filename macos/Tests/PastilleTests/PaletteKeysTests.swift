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

/// ⌘K, then ↑ on the first action: the last one is chosen, and ↓ goes back to the first.
@MainActor @Test func theActionsListLoopsAroundAtBothEnds() throws {
    let (p, host) = try hiddenPalette(count: 20)
    #expect(host.key(Press(key: "k", meta: true)))
    #expect(host.key(Press(key: "ArrowUp")))
    p.debugRender()
    #expect((p.debugChosenAction ?? 0) > 2, "the last action, at the bottom")
    #expect(host.key(Press(key: "ArrowDown")))
    p.debugRender()
    #expect(p.debugChosenAction == 0)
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

/// A ⌘ key event, as AppKit would deliver it to the palette.
@MainActor func commandKey(_ char: String) -> NSEvent {
    NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command, timestamp: 0, windowNumber: 0,
                     context: nil, characters: char, charactersIgnoringModifiers: char, isARepeat: false, keyCode: 0)!
}

/// Something typed in the search: ⌘A is not the palette's, and the field selects all of it, so the
/// search can be fixed at once. A second ⌘A, with all the text selected, selects the copies.
/// (⌘C, ⌘X, ⌘V go the same way, but would touch the real clipboard: not tested here.)
@MainActor @Test func commandASelectsTheTypedSearch() throws {
    let (p, _) = try hiddenPalette(count: 20)
    let field = try #require(p.debugType("facture"))
    #expect(!p.debugKey(Press(key: "a", meta: true)), "the first ⌘A belongs to the field")
    #expect(p.debugEdit(commandKey("a")))
    #expect(field.selectedRange == NSRange(location: 0, length: 7))
    #expect(p.debugKey(Press(key: "a", meta: true)), "the second ⌘A selects the copies")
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

/// The pointer focuses the row under it without scrolling the list: a scroll would bring another
/// row under the pointer, which would focus it and scroll again, up to the top. The keyboard
/// still brings the focused row into sight.
@MainActor @Test func thePointerFocusesWithoutScrollingButTheKeyboardScrolls() throws {
    let (p, host) = try hiddenPalette(count: 40)
    p.panel.contentView?.layoutSubtreeIfNeeded()
    p.debugScrollY = 400
    p.debugHover(9)
    p.debugRender()
    #expect(p.debugScrollY == 400)
    #expect(p.debugKey(Press(key: "ArrowUp")))
    for _ in 0..<8 { _ = p.debugKey(Press(key: "ArrowUp")) }
    p.debugRender()
    #expect(p.debugScrollY < 400, "the keyboard brings the focused row into sight")
    _ = host
}

/// The thumbnail of a capture copied as a file is read where it lies; any other file gives none.
@MainActor @Test func aThumbnailComesFromTheHistoryOrFromAnImageFile() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-thumb-\(UUID().uuidString)")
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let fixture = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("PastilleKitTests/Fixtures/ocr-text.png")
    #expect(backend.thumbnail(fixture.path) != nil)
    #expect(backend.thumbnail(dir.appendingPathComponent("state.json").path) == nil)
}

/// ↑ and ↓ bring the larger look of an image along, as the pointer does.
/// The palette is never shown, so the image is chosen but no window appears.
@MainActor @Test func theArrowsShowTheImageOfTheFocusedCopy() throws {
    let (p, host) = try hiddenPalette(count: 3)
    let image = try #require(try host.view().rows.compactMap { if case .item(let i) = $0 { return i.imagePath } else { return nil } }.first)
    #expect(p.debugPeeked == nil, "nothing shows at the opening")
    #expect(p.debugKey(Press(key: "ArrowDown")))
    p.debugRender()
    #expect(p.debugPeeked == nil, "a text has no image")
    #expect(p.debugKey(Press(key: "ArrowUp")))
    p.debugRender()
    #expect(p.debugPeeked == image)
}

/// ⌘K covers the list: the larger image of the focused copy goes with it.
@MainActor @Test func theActionsHideTheImageOfTheFocusedCopy() throws {
    let (p, host) = try hiddenPalette(count: 3)
    let image = try #require(try host.view().rows.compactMap { if case .item(let i) = $0 { return i.imagePath } else { return nil } }.first)
    #expect(p.debugKey(Press(key: "ArrowDown")))
    p.debugRender()
    #expect(p.debugKey(Press(key: "ArrowUp")))
    p.debugRender()
    #expect(p.debugPeeked == image)
    #expect(p.debugKey(Press(key: "k", meta: true)))
    p.debugRender()
    #expect(p.debugPeeked == nil)
}

/// A deleted copy does not stay on screen as a larger image.
@MainActor @Test func aDeletedImageDoesNotStayShown() throws {
    let (p, host) = try hiddenPalette(count: 3)
    let image = try #require(try host.view().rows.compactMap { if case .item(let i) = $0 { return i.imagePath } else { return nil } }.first)
    #expect(p.debugKey(Press(key: "ArrowDown")))
    p.debugRender()
    #expect(p.debugKey(Press(key: "ArrowUp")))
    p.debugRender()
    #expect(p.debugPeeked == image)
    #expect(p.debugKey(Press(key: "Delete")))
    p.debugRender()
    #expect(p.debugPeeked != image)
}

/// ⌫ to clear the search, held or pressed once too often: no copy goes; ⌘⌫ deletes one.
@MainActor @Test func backspaceAloneDeletesNoCopy() throws {
    let (_, host) = try hiddenPalette(count: 5)
    let count = { try host.view().rows.filter { if case .item = $0 { return true } else { return false } }.count }
    let before = try count()
    for _ in 0..<10 { host.key(Press(key: "Backspace", isRepeat: true)) }
    host.key(Press(key: "Backspace"))
    #expect(try count() == before)
    #expect(host.key(Press(key: "Backspace", meta: true)))
    #expect(try count() == before - 1)
}

/// The settings' content in the given language, laid out in a window built in memory, never shown.
@MainActor
func settingsStack(_ host: PaletteHost, lang: String) throws -> (NSWindow, NSStackView) {
    var settings = try host.settings().settings
    settings.lang = lang
    host.saveSettings(settings)
    let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: SettingsWindow.width, height: 400),
                          styleMask: [.titled], backing: .buffered, defer: true)
    window.contentView = SettingsWindow(host: host).debugContent
    window.contentView?.layoutSubtreeIfNeeded()
    return (window, try #require(window.contentView as? NSStackView))
}

/// Where a view's text sits, in its superview's coordinates.
@MainActor
func baseline(_ view: NSView) -> CGFloat {
    let rect = view.alignmentRect(forFrame: view.frame)
    let flipped = view.superview?.isFlipped ?? false
    return flipped ? rect.minY + view.firstBaselineOffsetFromTop : rect.maxY - view.firstBaselineOffsetFromTop
}

/// Each label of the settings grid sits on the same line as its menu's text, and the menus share
/// one width, in both languages.
@MainActor @Test func theSettingsLabelsLineUpWithTheirMenus() throws {
    let (_, host) = try hiddenPalette(count: 1)
    for lang in ["en", "fr"] {
        let (_, stack) = try settingsStack(host, lang: lang)
        let grid = try #require(stack.arrangedSubviews.first as? NSGridView)
        let menus = try (0..<grid.numberOfRows).map { try #require(grid.cell(atColumnIndex: 1, rowIndex: $0).contentView) }
        for row in 0..<grid.numberOfRows {
            let label = try #require(grid.cell(atColumnIndex: 0, rowIndex: row).contentView)
            #expect(abs(baseline(label) - baseline(menus[row])) <= 1,
                    "\(lang): row \(row) label at \(baseline(label)), its menu at \(baseline(menus[row]))")
        }
        let widths = Set(menus.map { $0.alignmentRect(forFrame: $0.frame).width.rounded() })
        #expect(widths.count == 1, "\(lang): the menus share one width, not \(widths.sorted())")
    }
}

/// Every setting lines up on the same left margin and stays inside the window, in both
/// languages, however long its label. The window is built in memory, never shown.
@MainActor @Test func theSettingsLineUpInsideTheWindow() throws {
    let (_, host) = try hiddenPalette(count: 1)
    for lang in ["en", "fr"] {
        let (window, stack) = try settingsStack(host, lang: lang)
        for view in stack.arrangedSubviews {
            let frame = view.alignmentRect(forFrame: view.frame)
            #expect(abs(frame.minX - 24) <= 2, "\(lang): \(type(of: view)) starts at the margin, not \(frame.minX)")
            #expect(frame.maxX <= stack.bounds.width - 24 + 4, "\(lang): \(type(of: view)) stays inside, not \(frame.maxX)")
        }
        #expect(window.frame.width == SettingsWindow.width + 0, "\(lang): the window keeps its width")
    }
}

@MainActor @Test func aListDrawnAgainUsesTheSameCellsNotNewOnes() throws {
    // Making a cell (its fields, layers, constraints) was most of what drawing a list cost: the
    // rows a search lets go are used again by the next one.
    let (palette, host) = try hiddenPalette(count: 300)
    host.setQuery("e")
    palette.debugRender()
    palette.debugDisplay()
    let first = Set(palette.debugCells.map(ObjectIdentifier.init))
    #expect(!first.isEmpty)
    for query in ["", "e", "", "e"] {
        host.setQuery(query)
        palette.debugRender()
        palette.debugDisplay()
    }
    let again = Set(palette.debugCells.map(ObjectIdentifier.init))
    #expect(again.isSubset(of: first), "\(again.subtracting(first).count) new cells of \(again.count)")
}

@MainActor @Test func everyRowInSightKeepsItsOwnCellAfterScrollingAndTyping() throws {
    // Cells let go are used again (aListDrawnAgainUsesTheSameCellsNotNewOnes): one given to two rows
    // left the other row empty, gaps in the history (0.7.0).
    let (palette, host) = try hiddenPalette(count: 300)
    palette.debugDisplay()
    var empty: [String] = []
    func check(_ what: String) {
        palette.debugRender()
        palette.debugDisplay()
        let rows = palette.debugRowsWithoutTheirCell
        if !rows.isEmpty { empty.append("\(what): rows \(rows)") }
    }
    for (step, y) in [CGFloat(0), 600, 1200, 300, 2000, 0, 900].enumerated() {
        palette.debugScrollY = y
        palette.debugDisplay()
        check("scrolled to \(y)")
        for index in stride(from: 0, to: 40, by: 3) { palette.debugHover(index); check("hover \(index) at \(y)") }
        for _ in 0..<12 { _ = palette.debugKey(Press(key: "ArrowDown")); check("down at \(y)") }
        host.setQuery(step.isMultiple(of: 2) ? "e" : "")
        check("typed at \(y)")
    }
    #expect(empty.isEmpty, "\(empty.prefix(5))")
}
