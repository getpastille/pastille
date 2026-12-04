import AppKit
import Foundation
import JavaScriptCore
import Testing
@testable import Pastille
@testable import PastilleKit

// Pastille's budgets at rest (benchmarks/budgets.json), the parts a test can hold: the history of
// the benchmark's 1,000 copies on disk, and the clipboard check the app makes a few times a second,
// its only work at rest. Memory and CPU in the app itself are measured by benchmarks/pastille.sh.

private let benchmarks = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("benchmarks")

private func budget(_ name: String) throws -> Double {
    let data = try Data(contentsOf: benchmarks.appendingPathComponent("budgets.json"))
    let budgets = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Double])
    return try #require(budgets[name], "no \(name) in budgets.json")
}

private func freshDir(_ name: String) -> URL {
    FileManager.default.temporaryDirectory.appendingPathComponent("pastille-\(name)-\(UUID().uuidString)")
}

/// The texts of the benchmark's first `count` copies (benchmarks/copies.js), its images left out.
private func benchmarkTexts(_ count: Int) throws -> [String] {
    let script = try String(contentsOf: benchmarks.appendingPathComponent("copies.js"), encoding: .utf8)
    let context = try #require(JSContext())
    let copies = try #require(context.evaluateScript(script)?.call(withArguments: [count])?.toArray() as? [[String: Any]])
    return copies.compactMap { $0["text"] as? String }
}

@Test func theHistoryOfAThousandCopiesStaysWithinItsDiskBudget() throws {
    let now = Date().timeIntervalSince1970 * 1000
    let items = try benchmarkTexts(1_000).enumerated().map { i, text -> [String: Any] in
        ["id": "c\(i)", "kind": "text", "text": text, "hash": "h\(i)", "createdAt": now - Double(i) * 600_000,
         "app": ["name": "Mail", "bundle": "com.apple.mail"]]
    }
    let state: [String: Any] = ["items": items, "boards": [["id": "favoris", "name": "Favoris", "items": []]]]
    let dir = freshDir("budget")
    let store = try Store(dir: dir, key: Data(repeating: 7, count: 32))
    try store.saveState(String(decoding: try JSONSerialization.data(withJSONObject: state), as: UTF8.self))
    let kb = Double(try Data(contentsOf: dir.appendingPathComponent("state.json")).count) / 1024
    let limit = try budget("historyKBFor1000Copies")
    #expect(kb <= limit, "the history of \(items.count) copies takes \(kb) KB on disk")
    print(String(format: "budget: history of %d copies, %.1f KB on disk (budget %.0f KB)", items.count, kb, limit))
}

/// At rest, the app checks the clipboard every `Backend.pollInterval`: with nothing new copied, each
/// check must cost so little that the app stays under its CPU budget at rest.
@MainActor @Test func checkingTheClipboardAtRestStaysWithinTheCpuBudget() throws {
    let board = NSPasteboard(name: NSPasteboard.Name("pastille-test-\(UUID().uuidString)"))
    let backend = try Backend(store: Store(dir: freshDir("rest"), key: nil), clipboard: Clipboard(board))
    func threadCpuSeconds() -> Double {
        var time = timespec()
        clock_gettime(CLOCK_THREAD_CPUTIME_ID, &time)
        return Double(time.tv_sec) + Double(time.tv_nsec) / 1e9
    }
    let checks = 1_000
    let start = threadCpuSeconds()
    for _ in 0..<checks { backend.poll() }
    let perCheck = (threadCpuSeconds() - start) / Double(checks)
    let percent = perCheck / Backend.pollInterval * 100
    let limit = try budget("restCpuPercent")
    #expect(percent <= limit, "a check takes \(perCheck * 1e6) µs: \(percent) % of the CPU at rest")
    print(String(format: "budget: a clipboard check at rest, %.1f µs, %.4f %% of the CPU (budget %.2f %%)", perCheck * 1e6, percent, limit))
    board.releaseGlobally()
}

/// For `benchmarks/memory-ci.sh` only (skipped otherwise): writes the benchmark's 1,000 copies as the
/// history of the app at PASTILLE_MEMORY_HISTORY_DIR, sealed with that app's key in a file, as Pastille
/// Bench keeps it. The app's memory is then measured in the app itself, not in this test process.
@Test(.enabled(if: ProcessInfo.processInfo.environment["PASTILLE_MEMORY_HISTORY_DIR"] != nil))
func writeTheBenchmarkHistoryForTheMemoryCheck() throws {
    let dir = URL(fileURLWithPath: try #require(ProcessInfo.processInfo.environment["PASTILLE_MEMORY_HISTORY_DIR"]))
    let now = Date().timeIntervalSince1970 * 1000
    let items = try benchmarkTexts(1_000).enumerated().map { i, text -> [String: Any] in
        ["id": "c\(i)", "kind": "text", "text": text, "hash": "h\(i)", "createdAt": now - Double(i) * 600_000,
         "app": ["name": "Mail", "bundle": "com.apple.mail"]]
    }
    let state: [String: Any] = ["items": items, "boards": [["id": "favoris", "name": "Favoris", "items": []]]]
    let store = try Store(dir: dir, key: try Store.devKey(dir: dir))
    try store.saveState(String(decoding: try JSONSerialization.data(withJSONObject: state), as: UTF8.self))
    #expect(store.loadState().contains("\"c999\""))
}
