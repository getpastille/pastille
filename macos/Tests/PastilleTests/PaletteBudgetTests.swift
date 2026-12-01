import AppKit
import Foundation
import JavaScriptCore
import Testing
@testable import Pastille
@testable import PastilleKit

// Pastille 1.0's budgets with 10,000 copies, checked at every change (benchmarks/README.md,
// "Budgets"): opening ≤ 75 ms and typing ≤ 50 ms at p95, the first search after an opening included.
// On a MacBook Air M1 they measure 4 to 25 ms: the budgets leave room for a slower machine, not for
// a regression. Memory is checked on the script's heap (app/test/performance.test.ts) and measured
// in the app itself (benchmarks/measure.sh): this test process keeps what a real app gives back.

private let copies = 10_000
/// The budgets are in milliseconds of the reference machine, a MacBook Air M1, where the calibration
/// work (benchmarks/calibration.js) takes 60 ms in JavaScriptCore: a slower machine, a CI runner, gets
/// as much more time as that same work takes it, and a faster one no less.
private let referenceCalibrationMs = 60.0
private let scale: Double = {
    let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("benchmarks/calibration.js")
    guard let script = try? String(contentsOf: url, encoding: .utf8),
          let measured = JSContext()?.evaluateScript(script)?.toDouble(), measured.isFinite, measured > 0 else { return 1 }
    return max(1, measured / referenceCalibrationMs)
}()
private let openingBudgetMs = 75.0 * scale
private let typingBudgetMs = 50.0 * scale

@MainActor
private func p95Milliseconds(_ runs: Int = 20, pause: Double = 0, _ work: () -> Void) -> Double {
    var samples: [Double] = []
    for _ in 0..<runs {
        if pause > 0 { spin(pause) }
        let start = DispatchTime.now().uptimeNanoseconds
        work()
        samples.append(Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6)
    }
    if ProcessInfo.processInfo.environment["PASTILLE_SAMPLES"] == "1" { print("samples", samples.map { Int($0) }) }
    return samples.sorted()[Int((Double(runs - 1) * 0.95).rounded())]
}

@MainActor @Test func tenThousandCopiesOpenAndTypeWithinBudget() throws {
    // Calibrated first, apart from what is timed.
    let scale = scale
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-budget-\(UUID().uuidString)")
    try realisticHistory(in: dir, count: copies)
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    let deadline = Date().addingTimeInterval(30)
    while (try? host.view(rows: 0..<1).rowCount) ?? 0 < copies, Date() < deadline { spin(0.05) }

    let palette = Palette(host: host, backend: backend)
    palette.debugRender()
    let opening = p95Milliseconds {
        host.emit("opened", ["at": (Date().timeIntervalSince1970 * 1000).rounded()])
        palette.debugRender()
    }
    #expect(opening <= openingBudgetMs, "opening takes \(opening) ms at p95")
    let cold = p95Milliseconds(10) {
        let fresh = Palette(host: host, backend: backend)
        host.emit("opened", ["at": (Date().timeIntervalSince1970 * 1000).rounded()])
        fresh.debugRender()
    }
    #expect(cold <= openingBudgetMs, "a cold opening takes \(cold) ms at p95")

    // A person opens the palette, then types: the first key comes a few hundred milliseconds later,
    // the time the palette prepares its search in. A key typed sooner prepares what it needs itself.
    host.emit("opened", ["at": (Date().timeIntervalSince1970 * 1000).rounded()])
    spin(0.3)
    var typed = 0
    var slowestTyping = 0.0
    for query in ["m", "me", "mee", "meeting", "meetng", "git checkout", "mail"] {
        // Keys come at least 50 ms apart: the event loop runs in between, as it does for a person.
        // Twenty keys, so that the p95 is a p95 and not the single slowest key.
        let typing = p95Milliseconds(20, pause: 0.05) {
            typed += 1
            host.setQuery(typed % 2 == 0 ? query : query + " ")
            palette.debugRender()
        }
        slowestTyping = max(slowestTyping, typing)
        #expect(typing <= typingBudgetMs, "typing \"\(query)\" takes \(typing) ms at p95")
    }

    print(String(format: "budgets (×%.1f for this machine): opening %.1f ms, cold opening %.1f ms, slowest typing %.1f ms (p95)",
                 scale, opening, cold, slowestTyping))
}
