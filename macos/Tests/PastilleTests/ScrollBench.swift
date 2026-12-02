import AppKit
import Foundation
import ImageIO
import Testing
@testable import Pastille
@testable import PastilleKit

// Scrolling a history of 10,000 copies from top to bottom (TASK-7), with a screenshot every 15
// copies: the images arrive as their rows come into sight, and must not pile up. Checked at each
// page: every row in sight is drawn complete (a cell, and an image row with its thumbnail), each
// thumbnail decoded at the size a row shows it (budgets.json, rowThumbnailPixels). At the end: the
// memory the second part of the scroll added (scrollMemoryGrowthMB), once the first pages have set
// up what stays. The palette is drawn in memory, never shown.

private let benchmarks = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("benchmarks")

private func budget(_ name: String) throws -> Double {
    let data = try Data(contentsOf: benchmarks.appendingPathComponent("budgets.json"))
    let budgets = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Double])
    return try #require(budgets[name], "no \(name) in budgets.json")
}

/// A screenshot of a 15-inch screen at 2×, as PNG: what most image copies are.
private func screenshotPNG(width: Int = 2880, height: Int = 1800) throws -> Data {
    let context = try #require(CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue))
    for band in 0..<18 {
        context.setFillColor(CGColor(red: CGFloat(band) / 18, green: 0.4, blue: 1 - CGFloat(band) / 18, alpha: 1))
        context.fill(CGRect(x: 0, y: band * height / 18, width: width, height: height / 18))
    }
    let image = try #require(context.makeImage())
    let data = NSMutableData()
    let destination = try #require(CGImageDestinationCreateWithData(data, "public.png" as CFString, 1, nil))
    CGImageDestinationAddImage(destination, image, nil)
    #expect(CGImageDestinationFinalize(destination))
    return data as Data
}

@MainActor @Test func scrollingTenThousandCopiesFillsEveryRowAndKeepsTheMemory() throws {
    _ = NSApplication.shared
    let maxPixels = try budget("rowThumbnailPixels")
    let maxGrowth = try budget("scrollMemoryGrowthMB")
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-scroll-\(UUID().uuidString)")
    try realisticHistory(in: dir, count: 10_000, image: screenshotPNG())
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    let deadline = Date().addingTimeInterval(30)
    while (try? host.view(rows: 0..<1).rowCount) ?? 0 < 10_000, Date() < deadline { spin(0.05) }
    let palette = Palette(host: host, backend: backend)
    palette.debugRender()
    palette.debugDisplay()

    let page: CGFloat = 400
    let end = palette.debugListHeight
    var incomplete: [CGFloat] = []
    var largest = 0
    var images = 0
    var settled = -1.0
    var y: CGFloat = 0
    while y < end {
        autoreleasepool {
            palette.debugScrollY = y
            palette.debugDisplay()
        }
        let rows = palette.debugRowsInSight
        if rows.contains(where: { !$0.complete }) { incomplete.append(y) }
        for pixels in rows.compactMap(\.thumbnailPixels) {
            images += 1
            largest = max(largest, pixels)
        }
        // A tenth of the way down, what stays for good is set up: the rest must add little.
        if settled < 0, y >= end / 10 { settled = footprintMB() }
        y += page
    }
    let grown = footprintMB() - settled
    print(String(format: "scroll: %.0f pt, %d image rows seen, largest thumbnail %d px, %.1f MB added after the first tenth",
                 end, images, largest, grown))
    #expect(end > 300_000, "the whole list is \(end) pt")
    #expect(images > 500, "only \(images) image rows were seen")
    #expect(incomplete.isEmpty, "rows drawn incomplete at \(incomplete.prefix(5)) (\(incomplete.count) pages)")
    #expect(Double(largest) <= maxPixels, "a row's thumbnail is decoded at \(largest) px")
    #expect(grown <= maxGrowth, "scrolling added \(grown) MB after the first tenth")
}
