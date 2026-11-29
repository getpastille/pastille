// SPDX-License-Identifier: MIT
// The editing shortcuts every Mac text field answers: ⌘A, ⌘C, ⌘X, ⌘V, ⌘Z, ⇧⌘Z. An app's Edit menu
// usually brings them; Pastille lives in the menu bar and has none, so the palette hands the field
// the action itself when a shortcut is not one of its own.

import AppKit

public enum TextEditing {
    public static func action(key: String, command: Bool, shift: Bool = false, option: Bool = false,
                              control: Bool = false) -> Selector? {
        guard command, !option, !control else { return nil }
        switch (key.lowercased(), shift) {
        case ("a", false): return #selector(NSText.selectAll(_:))
        case ("c", false): return #selector(NSText.copy(_:))
        case ("x", false): return #selector(NSText.cut(_:))
        case ("v", false): return #selector(NSText.paste(_:))
        case ("z", false): return Selector(("undo:"))
        case ("z", true): return Selector(("redo:"))
        default: return nil
        }
    }
}
