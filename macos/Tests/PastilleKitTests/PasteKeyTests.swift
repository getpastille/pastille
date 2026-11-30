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
    #expect(QueueProgress(json: ["done": 1, "total": 4]) == QueueProgress(done: 1, total: 4))
    #expect(QueueProgress(json: ["done": 4, "total": 4]) == nil, "all pasted: nothing to show")
    #expect(QueueProgress(json: ["done": 0, "total": 4]) == nil)
    #expect(QueueProgress(json: ["done": "1", "total": 4]) == nil)
    #expect(QueueProgress(json: NSNull()) == nil)
    #expect(QueueProgress(json: nil) == nil)
    #expect(QueueProgress(done: 2, total: 4).label == "2/4")
}
