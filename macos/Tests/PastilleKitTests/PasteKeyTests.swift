import Foundation
import CoreGraphics
import Testing
@testable import PastilleKit

@Test func onlyThePersonsOwnCommandVIsTaken() {
    let v: Int64 = 9
    #expect(PasteKeyTap.isPasteKey(keyCode: v, flags: .maskCommand, mark: 0))
    // Caps Lock or a function key held changes nothing.
    #expect(PasteKeyTap.isPasteKey(keyCode: v, flags: [.maskCommand, .maskAlphaShift], mark: 0))
    // ⇧⌘V opens the palette, ⌥⇧⌘V pastes without style: they stay the apps'.
    #expect(!PasteKeyTap.isPasteKey(keyCode: v, flags: [.maskCommand, .maskShift], mark: 0))
    #expect(!PasteKeyTap.isPasteKey(keyCode: v, flags: [.maskCommand, .maskAlternate], mark: 0))
    #expect(!PasteKeyTap.isPasteKey(keyCode: v, flags: [.maskCommand, .maskControl], mark: 0))
    #expect(!PasteKeyTap.isPasteKey(keyCode: v, flags: [], mark: 0))
    #expect(!PasteKeyTap.isPasteKey(keyCode: 8, flags: .maskCommand, mark: 0), "⌘C")
    // The ⌘V Pastille presses itself goes through.
    #expect(!PasteKeyTap.isPasteKey(keyCode: v, flags: .maskCommand, mark: PasteKeyTap.ownMark))
}

@Test func theQueueProgressComesFromThePalettesJSON() {
    #expect(QueueProgress(json: "2/4")?.label == "2/4")
    #expect(QueueProgress(json: "4/4 ✓")?.label == "4/4 ✓", "the end is said too")
    #expect(QueueProgress(json: "") == nil)
    #expect(QueueProgress(json: String(repeating: "x", count: 200)) == nil, "never a whole sentence in the menu bar")
    #expect(QueueProgress(json: ["done": 1, "total": 4]) == nil)
    #expect(QueueProgress(json: NSNull()) == nil)
    #expect(QueueProgress(json: nil) == nil)
}
