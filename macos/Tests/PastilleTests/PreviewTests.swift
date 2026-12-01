import AppKit
import Foundation
import ImageIO
import Testing
import UniformTypeIdentifiers
@testable import Pastille
@testable import PastilleKit

/// A PNG of `width` × `height` pixels, drawn with shapes so that it compresses as a photo-like capture does.
private func png(width: Int, height: Int) throws -> Data {
    let ctx = try #require(CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                     space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue))
    for i in 0..<64 {
        ctx.setFillColor(CGColor(red: CGFloat(i % 8) / 8, green: CGFloat(i / 8) / 8, blue: 0.5, alpha: 1))
        ctx.fill(CGRect(x: (i % 8) * width / 8, y: (i / 8) * height / 8, width: width / 8, height: height / 8))
    }
    let data = NSMutableData()
    let dest = try #require(CGImageDestinationCreateWithData(data, UTType.png.identifier as CFString, 1, nil))
    CGImageDestinationAddImage(dest, try #require(ctx.makeImage()), nil)
    #expect(CGImageDestinationFinalize(dest))
    return data as Data
}

/// A palette over a sealed history holding `items`, built but never shown.
@MainActor
private func palette(items: [[String: Any]], store: Store) throws -> (Palette, PaletteHost, Backend) {
    _ = NSApplication.shared
    let state: [String: Any] = ["items": items, "boards": [["id": "favoris", "name": "Favoris", "items": []]]]
    try store.saveState(String(decoding: try JSONSerialization.data(withJSONObject: state), as: UTF8.self))
    let backend = try Backend(store: store)
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    let deadline = Date().addingTimeInterval(5)
    while (try? host.view().rows.isEmpty) ?? true, Date() < deadline { spin(0.05) }
    let p = Palette(host: host, backend: backend)
    p.debugRender()
    return (p, host, backend)
}

private func sealedStore() throws -> Store {
    try Store(dir: FileManager.default.temporaryDirectory.appendingPathComponent("pastille-preview-\(UUID().uuidString)"),
              key: Data(repeating: 7, count: 32))
}

/// A 20-megapixel image copied (5472 × 3648, a camera's) is in the preview, drawn, within 200 ms of ⌘Y.
@MainActor @Test func aTwentyMegapixelImageIsPreviewedWithinTwoHundredMilliseconds() throws {
    let scale = scale
    let store = try sealedStore()
    let path = try store.savePNG(hash: "big", png: try png(width: 5472, height: 3648))
    let now = Date().timeIntervalSince1970 * 1000
    let (p, host, backend) = try palette(items: [["id": "a", "kind": "image", "text": "", "hash": "big", "createdAt": now, "imagePath": path]],
                                         store: store)
    var slowest = 0.0
    for _ in 0..<5 {
        backend.forgetThumbnails()
        let start = DispatchTime.now().uptimeNanoseconds
        #expect(host.key(Press(key: "y", meta: true)))
        p.debugRender()
        p.debugLayout()
        // Drawn into pixels, as on screen: an image is only decoded once drawn.
        let sheet = try #require(p.debugOverlayContent)
        let pixels = try #require(sheet.bitmapImageRepForCachingDisplay(in: sheet.bounds))
        sheet.cacheDisplay(in: sheet.bounds, to: pixels)
        slowest = max(slowest, Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6)
        #expect(host.key(Press(key: "Escape")))
        p.debugRender()
    }
    print(String(format: "a 20 MP image previewed in %.1f ms at worst (budget ×%.1f for this machine)", slowest, scale))
    #expect(slowest <= 200 * scale, "the preview took \(slowest) ms")
}

/// An image smaller than the preview is shown at its size, not blown up; a large one is made smaller.
@MainActor @Test func anImageIsShownAtItsSizeAndALargeOneSmaller() throws {
    let store = try sealedStore()
    let backend = try Backend(store: store)
    let small = try #require(backend.thumbnail(try store.savePNG(hash: "small", png: try png(width: 40, height: 20))))
    #expect(small.size == NSSize(width: 40, height: 20))
    let wide = try png(width: 4000, height: 2000)
    let large = try #require(backend.thumbnail(try store.savePNG(hash: "large", png: wide)))
    #expect(large.size == NSSize(width: 4000, height: 2000), "its size stays the image's, for the layout")
    let decoded = try #require(ImageFile.downsampled(wide)).image
    #expect(decoded.width == 1024 && decoded.height == 512, "but only the pixels a preview can show are decoded")
}

/// A file copied is previewed with its name, its folder and its size.
@MainActor @Test func aFileIsPreviewedWithItsNameFolderAndSize() throws {
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-file-\(UUID().uuidString)")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let file = folder.appendingPathComponent("report.pdf")
    try Data(repeating: 1, count: 2_000).write(to: file)
    let now = Date().timeIntervalSince1970 * 1000
    let (p, host, _) = try palette(items: [["id": "a", "kind": "file", "text": "report.pdf", "hash": "f", "createdAt": now,
                                           "files": [file.path]]], store: try sealedStore())
    #expect(host.key(Press(key: "y", meta: true)))
    p.debugRender()
    let text = p.debugOverlayText
    #expect(text.contains("report.pdf") && text.contains(folder.path) && text.contains(ByteCountFormatter.string(fromByteCount: 2_000, countStyle: .file)), "\(text)")
}
