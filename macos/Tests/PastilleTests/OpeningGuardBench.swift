import AppKit
import Foundation
import Testing
@testable import Pastille
@testable import PastilleKit

// The opening the guard compares between a pull request and main (benchmarks/opening-guard.mjs):
// a cold opening on 10,000 copies, a new palette drawn as the app opens it after it let the last one
// go. Runs only with PASTILLE_OPENING_GUARD=<side>, and prints `opening-guard <side> <p50 ms>`.
// The guard copies this file into main's checkout, so that both sides are timed the same way.
// PASTILLE_OPENING_DELAY_MS adds that much to each opening: the guard's way to fail on purpose.

private let guardSide = ProcessInfo.processInfo.environment["PASTILLE_OPENING_GUARD"]
private let openings = 30

@MainActor @Test(.enabled(if: guardSide != nil))
func openingGuardBench() throws {
    let delay = (ProcessInfo.processInfo.environment["PASTILLE_OPENING_DELAY_MS"].flatMap(Double.init) ?? 0) / 1000
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-guard-\(UUID().uuidString)")
    try realisticHistory(in: dir, count: 10_000)
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    let deadline = Date().addingTimeInterval(30)
    while (try? host.view(rows: 0..<1).rowCount) ?? 0 < 10_000, Date() < deadline { spin(0.05) }
    #expect(try host.view(rows: 0..<1).rowCount >= 10_000)

    var samples: [Double] = []
    for run in 0..<(openings + 3) {
        let start = DispatchTime.now().uptimeNanoseconds
        let palette = Palette(host: host, backend: backend)
        host.emit("opened", ["at": (Date().timeIntervalSince1970 * 1000).rounded()])
        palette.debugRender()
        if delay > 0 { Thread.sleep(forTimeInterval: delay) }
        // The first openings warm the script engine up, as the app's first ones do: left out.
        if run >= 3 { samples.append(Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6) }
    }
    let p50 = samples.sorted()[samples.count / 2]
    print(String(format: "opening-guard %@ %.2f", guardSide ?? "", p50))
}
