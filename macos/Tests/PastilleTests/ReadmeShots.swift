import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

// The pictures of the README, drawn from the real native palette, never shown on screen: each step
// is rendered in memory and written as a PNG. Run on demand only, by scripts/readme-shots.sh.

private let shotsDir = ProcessInfo.processInfo.environment["PASTILLE_SHOTS_DIR"] ?? ""

/// The invoice in the demo history: a screenshot whose text only the OCR can find.
private let invoiceLines = ["Studio Nord", "Invoice 2026-118", "Design review, December", "Total 1,240.00 EUR"]

/// An invoice drawn as a screenshot would be: dark text on white, 1200 × 680 pixels.
private func invoicePNG() throws -> Data {
    let size = NSSize(width: 1200, height: 680)
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: Int(size.width), pixelsHigh: Int(size.height),
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
    ), let context = NSGraphicsContext(bitmapImageRep: rep) else { throw ShotError.noImage }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    NSColor.white.setFill()
    NSRect(origin: .zero, size: size).fill()
    for (index, line) in invoiceLines.enumerated() {
        let font = NSFont.systemFont(ofSize: index == 1 ? 72 : 48, weight: index == 1 ? .bold : .regular)
        line.draw(at: NSPoint(x: 80, y: size.height - 140 - CGFloat(index) * 120),
                  withAttributes: [.font: font, .foregroundColor: NSColor.black])
    }
    NSGraphicsContext.restoreGraphicsState()
    guard let png = rep.representation(using: .png, properties: [:]) else { throw ShotError.noImage }
    return png
}

/// A history that looks like a working day: code, a link, a colour, an address, a masked key, and an
/// invoice screenshot from three days ago, its text read by the app's own OCR.
private func demoHistory(in dir: URL, invoice: (path: String, png: Data)) throws {
    let images = dir.appendingPathComponent("images")
    try FileManager.default.createDirectory(at: images, withIntermediateDirectories: true)
    let now = Date().timeIntervalSince1970 * 1000
    let min = 60_000.0
    func copy(_ id: String, _ kind: String, _ text: String, ago: Double, app: (String, String), extra: [String: Any] = [:])
        -> [String: Any]
    {
        ["id": id, "kind": kind, "text": text, "hash": "h-\(id)", "createdAt": now - ago * min,
         "app": ["name": app.0, "bundle": app.1]].merging(extra) { _, new in new }
    }
    let xcode = ("Xcode", "com.apple.dt.Xcode"), safari = ("Safari", "com.apple.Safari")
    let figma = ("Figma", "com.figma.Desktop"), mail = ("Mail", "com.apple.mail")
    let terminal = ("Terminal", "com.apple.Terminal"), notes = ("Notes", "com.apple.Notes")
    let items: [[String: Any]] = [
        copy("rebase", "code", "git rebase -i HEAD~3", ago: 0.2, app: terminal),
        copy("pr", "link", "https://github.com/getpastille/pastille/pull/14", ago: 2, app: safari,
             extra: ["source": ["title": "Favorites keep at hand what you paste again and again",
                                "url": "https://github.com/getpastille/pastille/pull/14"]]),
        copy("accent", "text", "#4F46E5", ago: 6, app: figma),
        copy("reply", "text", "Thanks, I'll get back to you tomorrow with the numbers.", ago: 9, app: mail,
             extra: ["uses": 3, "usedAt": now - 9 * min]),
        copy("key", "text", "sk-live-51Hc0ffee7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2", ago: 12, app: terminal),
        copy("reduce", "code", "const total = items.reduce((sum, item) => sum + item.price, 0);", ago: 25, app: xcode),
        copy("meeting", "text", "Design review moved to Thursday 10:00, room Alto.", ago: 60, app: notes),
        copy("train", "text", "Train to Lyon, Friday 18:04, coach 7, seat 42", ago: 140, app: mail),
        copy("invoice", "image", "", ago: 4_300, app: ("Preview", "com.apple.Preview"),
             extra: ["imagePath": invoice.path, "ocrText": OCR.text(png: invoice.png)]),
    ]
    let favorites: [[String: Any]] = [
        ["id": "f-address", "kind": "text", "text": "12 rue des Lilas, 69003 Lyon", "hash": "f-address", "createdAt": now - 9e8],
        ["id": "f-mail", "kind": "text", "text": "hello@studio-nord.fr", "hash": "f-mail", "createdAt": now - 9e8],
        ["id": "f-sign", "kind": "text", "text": "Best,\nThe Studio Nord team", "hash": "f-sign", "createdAt": now - 9e8],
    ]
    let state: [String: Any] = ["items": items, "boards": [["id": "favoris", "name": "Favoris", "items": favorites]]]
    try JSONSerialization.data(withJSONObject: state).write(to: dir.appendingPathComponent("state.json"))
    try Data(#"{"lang": "en"}"#.utf8).write(to: dir.appendingPathComponent("settings.json"))
}

/// Pixels per point of the pictures: 4 draws the palette at 1440 × 1920, enough for a 4K frame.
private let shotScale = 4.0

/// The palette's content as a PNG, drawn in memory at `shotScale`, whatever the screen's own scale.
@MainActor private func write(_ palette: Palette, to name: String) throws {
    palette.debugRender()
    guard let view = palette.panel.contentView else { throw ShotError.noView }
    let size = view.bounds.size
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: Int(size.width * shotScale), pixelsHigh: Int(size.height * shotScale),
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
    ) else { throw ShotError.noImage }
    rep.size = size
    view.cacheDisplay(in: view.bounds, to: rep)
    guard let png = rep.representation(using: .png, properties: [:]) else { throw ShotError.noImage }
    try png.write(to: URL(fileURLWithPath: shotsDir).appendingPathComponent("\(name).png"))
}

private enum ShotError: Error { case noView, noImage }

@MainActor private func demoPalette(_ appearance: NSAppearance.Name) throws -> (Palette, PaletteHost) {
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-shots-\(UUID().uuidString)")
    let store = try Store(dir: dir, key: nil)
    let png = try invoicePNG()
    let path = try store.savePNG(hash: "invoice", png: png)
    try demoHistory(in: dir, invoice: (path, png))
    let backend = try Backend(store: store)
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    let deadline = Date().addingTimeInterval(5)
    while (try? host.view().rows.isEmpty) ?? true, Date() < deadline { spin(0.05) }
    let palette = Palette(host: host, backend: backend)
    palette.panel.appearance = NSAppearance(named: appearance)
    palette.debugRender()
    return (palette, host)
}

/// Each step of a scene: `<scene>-<suffix>-<nn>.png`.
@MainActor private func scene(_ name: String, _ suffix: String, _ palette: Palette, steps: [() -> Void]) throws {
    for (index, step) in steps.enumerated() {
        step()
        spin(0.15)
        try write(palette, to: String(format: "%@-%@-%02d", name, suffix, index))
    }
}

/// One palette per appearance: AppKit keeps colours resolved for the first one it drew.
@MainActor @Test(.enabled(if: !shotsDir.isEmpty, "set PASTILLE_SHOTS_DIR to draw the README pictures"))
func drawTheReadmePictures() throws {
    for (appearance, suffix) in [(NSAppearance.Name.aqua, "light"), (.darkAqua, "dark")] {
        let (palette, host) = try demoPalette(appearance)
        let key = { (press: Press) in _ = host.key(press) }
        try scene("history", suffix, palette, steps: [{}])
        try scene("search", suffix, palette, steps: [
            {}, { host.setQuery("l") }, { host.setQuery("ly") }, { host.setQuery("lyo") },
        ])
        host.setQuery("")
        try scene("actions", suffix, palette, steps: [{ key(Press(key: "k", meta: true)) }])
        key(Press(key: "Escape"))
        try scene("filter", suffix, palette, steps: [{ host.setQuery("app:terminal") }])
        host.setQuery("")
        try scene("ocr", suffix, palette, steps: [
            {}, { host.setQuery("i") }, { host.setQuery("inv") }, { host.setQuery("invoice") },
            { host.setQuery("invoice total") }, { key(Press(key: "y", meta: true)) },
        ])
        key(Press(key: "Escape"))
        host.setQuery("")
        try scene("keys", suffix, palette, steps: [
            {},
            { key(Press(key: "ArrowDown")) },
            { key(Press(key: "ArrowDown")) },
            { key(Press(key: "ArrowDown")) },
            { key(Press(key: "k", meta: true)) },
            { key(Press(key: "Escape")) },
            { key(Press(key: "ArrowUp")) },
        ])
        key(Press(key: "ArrowUp"))
        key(Press(key: "ArrowUp"))
        try scene("favorite", suffix, palette, steps: [
            {},
            { key(Press(key: "ArrowDown")); key(Press(key: "ArrowDown")); key(Press(key: "ArrowDown")) },
            { key(Press(key: "t", meta: true)) },
            { key(Press(key: "Tab")) },
            { key(Press(key: "ArrowDown")) },
            { key(Press(key: "ArrowDown")) },
        ])
    }
}
