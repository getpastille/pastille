import AppKit
import Testing
@testable import Pastille
@testable import PastilleKit

// Compact mode (TASK-22): lower rows with the title alone, a third more copies in sight.

@MainActor @Test func compactModeShowsAThirdMoreRowsTheTitleAloneAndAsWide() throws {
    let (palette, host) = try hiddenPalette(count: 300)
    palette.debugDisplay()
    let normal = palette.debugRowCountInSight
    let normalTitle = try #require(palette.debugCells.compactMap { $0 as? ItemCell }.first).debugTitleWidth
    #expect(try !host.view().compact)

    var settings = Settings.defaults(lang: "en", channel: .github)
    settings.compact = true
    host.saveSettings(settings)
    spin(0.3)
    #expect(try host.view().compact)
    palette.debugRender()
    palette.debugDisplay()
    let cells = palette.debugCells.compactMap { $0 as? ItemCell }
    #expect(!cells.isEmpty)
    #expect(cells.allSatisfy { $0.frame.height == Style.compactRowHeight && !$0.debugShowsDetail })
    #expect(palette.debugRowCountInSight * 10 >= normal * 13, "\(palette.debugRowCountInSight) rows in sight, \(normal) before")
    #expect(try #require(cells.first).debugTitleWidth >= normalTitle - 1, "the title is not cut shorter")

    settings.compact = false
    host.saveSettings(settings)
    spin(0.3)
    palette.debugRender()
    palette.debugDisplay()
    #expect(palette.debugCells.compactMap { $0 as? ItemCell }.allSatisfy { $0.frame.height == Style.rowHeight })
}

/// A search sets the title in bold where it found the words: the title must stay on one line, cut at
/// its end, rather than wrap into a row one line high and lose its first line.
@MainActor @Test func aTitleWithFoundWordsInBoldStaysOnOneLine() throws {
    let (palette, host) = try hiddenPalette(count: 20)
    host.setQuery("historique")
    spin(0.3)
    palette.debugRender()
    palette.debugDisplay()
    let cells = palette.debugCells.compactMap { $0 as? ItemCell }
    #expect(!cells.isEmpty)
    #expect(cells.allSatisfy { $0.debugTitleLines == 1 }, "\(cells.map(\.debugTitleLines))")
}

/// ⌘N on a board puts the keyboard in its new snippet field, and the next drawing leaves it there.
@MainActor @Test func commandNOnABoardTypesANewSnippet() throws {
    let (palette, host) = try hiddenPalette(count: 5)
    host.setTab("boards")
    spin(0.2)
    palette.debugRender()
    #expect(!palette.debugSnippetHasKeys)
    #expect(host.key(Press(key: "n", meta: true)))
    spin(0.2)
    palette.debugRender()
    palette.debugRender()
    #expect(palette.debugSnippetHasKeys)
}

/// A palette made again (the closed one goes after a moment) does not answer a ⌘N made in the one before:
/// the keyboard stays in the search.
@MainActor @Test func aPaletteMadeAgainLeavesTheSnippetFieldAlone() throws {
    let (palette, host) = try hiddenPalette(count: 5)
    host.setTab("boards")
    palette.debugRender()
    #expect(host.key(Press(key: "n", meta: true)))
    spin(0.2)
    palette.debugRender()
    #expect(palette.debugSnippetHasKeys)
    let again = Palette(host: host, backend: palette.debugBackend)
    again.debugRender()
    again.debugRender()
    #expect(!again.debugSnippetHasKeys)
}
