import AppKit
import Testing
@testable import Pastille

// Dark mode and Increase contrast, followed while Pastille runs (TASK-23): the palette's own colours
// are dynamic, and a layer is painted again in the appearance of its view.

@MainActor private func alpha(_ color: NSColor, in name: NSAppearance.Name) throws -> CGFloat {
    let appearance = try #require(NSAppearance(named: name))
    var alpha: CGFloat = 0
    appearance.performAsCurrentDrawingAppearance { alpha = color.cgColor.alpha }
    return alpha
}

@MainActor @Test func increaseContrastDrawsThePalettesLinesAndFocusStronger() throws {
    for color in [Style.line, Style.soft, Style.marked] {
        #expect(try alpha(color, in: .accessibilityHighContrastAqua) > alpha(color, in: .aqua))
        #expect(try alpha(color, in: .accessibilityHighContrastDarkAqua) > alpha(color, in: .darkAqua))
    }
    let dark = try #require(NSAppearance(named: .accessibilityHighContrastDarkAqua))
    #expect(Style.tone(dark) == (dark: true, highContrast: true))
}

@MainActor @Test func aLayerColourFollowsTheViewsAppearance() throws {
    let view = NSView()
    view.appearance = NSAppearance(named: .darkAqua)
    let onDark = try #require(view.layerColor(Style.soft)?.components)
    view.appearance = NSAppearance(named: .aqua)
    let onLight = try #require(view.layerColor(Style.soft)?.components)
    #expect(onDark[0] > 0.9, "white, faded, on dark")
    #expect(onLight[0] < 0.2, "near black, faded, on light")
    #expect(view.layerColor(nil) == nil)
}
