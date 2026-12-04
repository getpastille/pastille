import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

// The palette is opened for real here, on the test machine's screen, then closed.

/// Opened, then closed by a copy as by a paste, the palette never makes Pastille the active app: the
/// app the person was in keeps the focus, so ⌘V lands there and the keyboard is its own again (TASK-8).
/// The panel takes the keys without activating Pastille (a non-activating panel); an activating
/// window would bring Pastille in front, and the app the person was in would lose the keyboard.
@MainActor @Test func openingAndClosingThePaletteNeverTakesTheFocusFromTheAppInFront() throws {
    let (palette, _) = try hiddenPalette(count: 5)
    let wasActive = NSApp.isActive
    let front = NSWorkspace.shared.frontmostApplication?.processIdentifier
    palette.open(under: nil)
    spin(0.2)
    #expect(palette.debugPanel.styleMask.contains(.nonactivatingPanel))
    #expect(NSApp.isActive == wasActive, "opening activated Pastille")
    #expect(NSWorkspace.shared.frontmostApplication?.processIdentifier == front)
    // A paste or a copy closes it so (BackendPasteTests: both hide the palette).
    palette.close()
    spin(0.2)
    #expect(NSApp.isActive == wasActive)
    #expect(NSWorkspace.shared.frontmostApplication?.processIdentifier == front)
}
