import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

// Rows drawn to PNG files, to compare their look before and after a change of their layout.
//   ROW_SNAPSHOT_DIR=/some/dir swift test --filter rowLookSnapshots

private let snapshotDir = ProcessInfo.processInfo.environment["ROW_SNAPSHOT_DIR"]

@MainActor @Test(.enabled(if: snapshotDir != nil)) func rowLookSnapshots() throws {
    let rows: [(String, String)] = [
        ("text", #"{"type":"item","index":0,"id":"a","title":"Meeting notes for the release","detail":"Notes · 2 min","kind":"text","mono":false,"focused":false,"marked":false,"number":"⌘1"}"#),
        ("focused", #"{"type":"item","index":1,"id":"b","title":"function screenshot185(input) { const feedback = input.map(x => x * 88); return cluster; }","detail":"Aurora Viewer · 7 h","kind":"code","mono":true,"focused":true,"marked":false,"number":"⌘2"}"#),
        ("marked", #"{"type":"item","index":2,"id":"c","title":"https://example.org/train/996?ref=budget","detail":"Safari · hier","kind":"link","mono":false,"focused":false,"marked":true}"#),
        ("swatch", ##"{"type":"item","index":3,"id":"d","title":"#4f46e5","detail":"Figma · 3 j","kind":"text","mono":true,"focused":false,"marked":false,"swatch":"#4f46e5","number":"⌘4"}"##),
    ]
    for (name, json) in rows {
        guard case .item(let item) = try JSONDecoder().decode(ViewRow.self, from: Data(json.utf8)) else { continue }
        let cell = ItemCell()
        cell.frame = NSRect(x: 0, y: 0, width: 348, height: Style.rowHeight)
        cell.appearance = NSAppearance(named: .aqua)
        cell.show(item, thumbnail: nil)
        cell.layoutSubtreeIfNeeded()
        let rep = cell.bitmapImageRepForCachingDisplay(in: cell.bounds)!
        cell.cacheDisplay(in: cell.bounds, to: rep)
        try rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: snapshotDir!).appendingPathComponent("\(name).png"))
    }
}
