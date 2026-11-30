import AppKit
import Testing
@testable import Pastille

// The frames measured on a 1728 × 1117 screen with a notch (menu bar 37 pt high).
private let main = NSRect(x: 0, y: 0, width: 1728, height: 1117)
private let visible = NSRect(x: 0, y: 0, width: 1728, height: 1080)
private let bar: CGFloat = 37
private let size = Palette.size
/// The icon in its place, in the menu bar.
private let placed = NSRect(x: 1034, y: 1087.5, width: 22, height: 22)
/// The same icon while the menu bar hides: just above the screen.
private let hidden = NSRect(x: 1034, y: 1124.5, width: 22, height: 22)
/// The icon just after launch, before the menu bar places it: below the main screen.
private let unplaced = NSRect(x: 8, y: -29.5, width: 22, height: 22)

@Test func anIconInTheMenuBarBelongsToItsScreen() {
    #expect(StatusItem.menuBar(of: placed, among: [(main, bar)]) == 0)
}

@Test func anIconAboveAHiddenMenuBarBelongsToTheScreenBelowIt() {
    #expect(StatusItem.menuBar(of: hidden, among: [(main, bar)]) == 0)
    let above = NSRect(x: 0, y: 1117, width: 1728, height: 1117)
    #expect(StatusItem.menuBar(of: hidden, among: [(above, bar), (main, bar)]) == 1)
}

@Test func anIconNotPlacedYetBelongsToNoScreen() {
    #expect(StatusItem.menuBar(of: unplaced, among: [(main, bar)]) == nil)
}

@Test func thePaletteHangsUnderItsIcon() {
    let origin = Palette.origin(of: size, under: placed, screen: main, visible: visible, bar: bar)
    #expect(origin == NSPoint(x: placed.midX - size.width / 2, y: placed.minY - size.height - 6))
}

@Test func underAHiddenMenuBarThePaletteStaysBelowTheNotch() {
    let origin = Palette.origin(of: size, under: hidden, screen: main, visible: main, bar: bar)
    #expect(origin.y + size.height == main.maxY - bar - 6)
}

@Test func thePaletteStaysInsideTheVisibleArea() {
    let corner = NSRect(x: 1700, y: 1087.5, width: 22, height: 22)
    let origin = Palette.origin(of: size, under: corner, screen: main, visible: visible, bar: bar)
    #expect(origin.x == visible.maxX - size.width - 6)
}
