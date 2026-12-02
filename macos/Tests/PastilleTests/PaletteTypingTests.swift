import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

/// Keys typed faster than the palette draws: each goes through the search field's editor, as a
/// person's keys do, and the palette draws only after some of them. Every key stays in the field
/// and in the search, and the list is the one the whole search gives when typed at once: no key
/// lost, no list that jumps to an older search.
@MainActor @Test func keysTypedFasterThanThePaletteDrawsAreAllKept() throws {
    let (p, host) = try hiddenPalette(count: 300)
    let typed = "numéro 185"
    let editor = try #require(p.debugType("") as? NSTextView)
    for (index, character) in typed.enumerated() {
        editor.insertText(String(character), replacementRange: editor.selectedRange())
        if index % 3 == 2 { p.debugRender() }
    }
    p.debugRender()
    #expect(editor.string == typed)
    let typedFast = try host.view()
    #expect(typedFast.query == typed)

    host.setQuery("")
    host.setQuery(typed)
    let typedAtOnce = try host.view()
    #expect(typedFast.rows == typedAtOnce.rows)
    #expect(typedFast.focusRow == typedAtOnce.focusRow)
    guard case .item(let first) = typedFast.rows.first(where: { if case .item = $0 { true } else { false } }) else {
        Issue.record("no copy found for \(typed)")
        return
    }
    #expect(first.title.contains("185"), "first row: \(first.title)")
}
