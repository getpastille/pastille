import AppKit
import Testing
@testable import PastilleKit

@Test func theStandardEditingShortcutsReachTheField() {
    #expect(TextEditing.action(key: "a", command: true) == #selector(NSText.selectAll(_:)))
    #expect(TextEditing.action(key: "c", command: true) == #selector(NSText.copy(_:)))
    #expect(TextEditing.action(key: "x", command: true) == #selector(NSText.cut(_:)))
    #expect(TextEditing.action(key: "v", command: true) == #selector(NSText.paste(_:)))
    #expect(TextEditing.action(key: "z", command: true) == Selector(("undo:")))
    #expect(TextEditing.action(key: "z", command: true, shift: true) == Selector(("redo:")))
}

@Test func capitalsAndOtherLayoutsGiveTheSameAction() {
    // ⇧ turns the character into a capital; Caps Lock too.
    #expect(TextEditing.action(key: "Z", command: true, shift: true) == Selector(("redo:")))
    #expect(TextEditing.action(key: "A", command: true) == #selector(NSText.selectAll(_:)))
}

@Test func withoutCommandOrWithAnotherModifierItIsNotAnEditingShortcut() {
    #expect(TextEditing.action(key: "a", command: false) == nil)
    #expect(TextEditing.action(key: "a", command: true, option: true) == nil)
    #expect(TextEditing.action(key: "a", command: true, control: true) == nil)
    #expect(TextEditing.action(key: "a", command: true, shift: true) == nil)
    #expect(TextEditing.action(key: "k", command: true) == nil)
}
