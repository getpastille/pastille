import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

// Where the time of an opening goes, step by step, on synthetic histories of 1,000 and 10,000 copies.
// A measurement, not a check: it runs only with PASTILLE_BENCH=1 and prints p50 and p95 in ms.
//   PASTILLE_BENCH=1 swift test --filter PaletteOpenBench

private let benchEnabled = ProcessInfo.processInfo.environment["PASTILLE_BENCH"] == "1"

@MainActor
private func milliseconds(_ runs: Int, _ work: () throws -> Void) rethrows -> (p50: Double, p95: Double) {
    var samples: [Double] = []
    for _ in 0..<runs {
        let start = DispatchTime.now().uptimeNanoseconds
        try work()
        samples.append(Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6)
    }
    let sorted = samples.sorted()
    return (sorted[sorted.count / 2], sorted[min(sorted.count - 1, Int((Double(sorted.count - 1) * 0.95).rounded()))])
}

@MainActor
private func report(_ count: Int, _ step: String, _ result: (p50: Double, p95: Double)) {
    print(String(format: "bench %6d copies  %-34@ p50 %7.2f ms   p95 %7.2f ms", count, step, result.p50, result.p95))
}

@MainActor @Test(.enabled(if: benchEnabled), arguments: [1_000, 10_000])
func paletteOpenBench(count: Int) throws {
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-bench-\(UUID().uuidString)")
    try realisticHistory(in: dir, count: count)
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    let deadline = Date().addingTimeInterval(20)
    while (try? host.view().rows.count) ?? 0 < count, Date() < deadline { spin(0.05) }
    let palette = Palette(host: host, backend: backend)
    palette.debugRender()
    #expect(try host.view().rows.count >= count)

    report(count, "view(): every row", try milliseconds(30) { _ = try host.view() })
    report(count, "view(rows:): the rows on screen", try milliseconds(30) { _ = try host.view(rows: 0..<55) })
    report(count, "warm opening (opened + render)", milliseconds(30) {
        host.emit("opened", ["at": (Date().timeIntervalSince1970 * 1000).rounded()])
        palette.debugRender()
    })
    var typed = 0
    for query in ["m", "me", "mee", "meeting", "meetng", "git checkout"] {
        report(count, "type \"\(query)\" (search + render)", milliseconds(15) {
            typed += 1
            host.setQuery(typed % 2 == 0 ? query : query + " ")
            palette.debugRender()
        })
    }
    // A person typing "185", key by key, split into the engine, the view and the drawing.
    for query in ["1", "18", "185", "185 "] {
        host.setQuery("")
        palette.debugRender()
        palette.debugDisplay()
        var engine: [Double] = [], view: [Double] = [], layout: [Double] = [], draw: [Double] = []
        for _ in 0..<15 {
            host.setQuery("")
            palette.debugRender()
            palette.debugDisplay()
            var t = DispatchTime.now().uptimeNanoseconds
            let lap = { () -> Double in
                let now = DispatchTime.now().uptimeNanoseconds
                defer { t = now }
                return Double(now - t) / 1e6
            }
            host.setQuery(query)
            _ = try? host.view(rows: 0..<55)
            engine.append(lap())
            palette.debugRender()
            view.append(lap())
            palette.debugLayout()
            layout.append(lap())
            palette.debugDisplay()
            draw.append(lap())
        }
        for (name, samples) in [("engine+view()", engine), ("render (JS again + AppKit)", view), ("layout", layout), ("display", draw)] {
            let sorted = samples.sorted()
            report(count, "\"\(query)\" \(name)", (sorted[sorted.count / 2], sorted[sorted.count - 1]))
        }
    }
    // PASTILLE_PROFILE=<seconds>: types "1" and clears it in a loop, for a sampler to watch.
    if let seconds = ProcessInfo.processInfo.environment["PASTILLE_PROFILE"].flatMap(Double.init), count == 1_000 {
        FileHandle.standardError.write(Data("profile pid \(ProcessInfo.processInfo.processIdentifier)\n".utf8))
        let end = Date().addingTimeInterval(seconds)
        while Date() < end {
            host.setQuery("1"); palette.debugRender(); palette.debugDisplay()
            host.setQuery(""); palette.debugRender(); palette.debugDisplay()
        }
    }
    host.setQuery("")
    report(count, "cold opening (new palette + render)", milliseconds(10) {
        let fresh = Palette(host: host, backend: backend)
        host.emit("opened", ["at": (Date().timeIntervalSince1970 * 1000).rounded()])
        fresh.debugRender()
    })
}
