import AppKit
import Foundation
import JavaScriptCore
import Testing
@testable import Pastille
@testable import PastilleKit

// Pastille 1.0's budgets, checked at every change (benchmarks/README.md, "Budgets"): opening ≤ 75 ms
// and typing ≤ 50 ms at p95, the first search after an opening included, on 100 copies that each try
// an edge case.
// On a MacBook Air M1 they measure 4 to 25 ms: the budgets leave room for a slower machine, not for
// a regression. Memory is checked on the script's heap (app/test/performance.test.ts) and measured
// in the app itself (benchmarks/measure.sh): this test process keeps what a real app gives back.

/// The budgets are in milliseconds of the reference machine, a MacBook Air M1, where the calibration
/// work (benchmarks/calibration.js) takes 60 ms in JavaScriptCore: a slower machine, a CI runner, gets
/// as much more time as that same work takes it, and a faster one no less.
private let referenceCalibrationMs = 60.0
let scale: Double = {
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

/// 100 copies, each unlike the others, most of them a case the search or a row could trip on: one
/// character, emoji sequences, right-to-left and combining scripts, a 500-letter word, code, URLs, files that are gone, an image whose file is
/// gone, HTML, look-alike secrets, the search's own filter words and regex characters as text.
private func edgeCaseHistory(in dir: URL) throws {
    let images = dir.appendingPathComponent("images")
    try FileManager.default.createDirectory(at: images, withIntermediateDirectories: true)
    let png = try Data(contentsOf: URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("PastilleKitTests/Fixtures/ocr-text.png"))
    let texts: [String] = [
        "a", ".", "0", "-1", "3.14159265358979323846", "1e308", "NaN",
        "😀", "👨‍👩‍👧‍👦", "🇫🇷🇯🇵🇺🇸", "🏳️‍🌈 drapeau", "e\u{301}te\u{301} (é in two code points)", "été (é in one)",
        "İstanbul ıi", "Straße STRASSE", "ﬁnance (ligature)", "Ｆｕｌｌｗｉｄｔｈ ｍｅｅｔｉｎｇ",
        "مرحبا بالعالم، اجتماع الساعة ١٠", "שלום עולם meeting at 10", "abc \u{202E}gnitpecxe\u{202C} def",
        "你好世界，会议在十点", "こんにちは、ミーティング", "안녕하세요 회의", "สวัสดีครับ ประชุม",
        "Z̤̺̈ä̬l̘̈g̪̋o̺̓ t̼̂e̞̿x̖̾t̛̙", "tab\tseparated\tvalues\n1\t2\t3", "line one\r\nline two\r\n",
        String(repeating: "x", count: 500), String(repeating: "mee", count: 200),
        "type:image date:2026-11-28 week -app:slack pasted", "(.*)[a-z]+^$\\d{3}|?+*", "%s %d %@ {0} ${HOME} $(rm -rf /)",
        "<script>alert('meeting')</script>", "' OR 1=1; DROP TABLE copies; --", "\\\\server\\share\\file.txt",
        "password: hunter2", "sk-ant-api03-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "4111 1111 1111 1111",
        "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----",
        "#ff0000", "rgb(12, 34, 56)", "hsl(210 50% 40%)", "+33 6 12 34 56 78", "jane.doe+meeting@example.com",
        "48.8584, 2.2945", "10 rue de Rivoli, 75001 Paris", "Meeting tomorrow at 14:30 with the team",
        "git checkout -b feature/meeting-notes", "git commit -m \"fix: meeting\"", "npm run macos:test",
        "func meeting(at date: Date) -> Bool { date > .now }", "const meet = async () => { await fetch('/api') }",
        "SELECT * FROM meetings WHERE starts_at > now() ORDER BY 1;", "{\"meeting\": {\"at\": [1, 2, {\"deep\": null}]}}",
        "def meeting(self):\n    return None", "fn main() { println!(\"meeting\"); }",
        "Traceback (most recent call last):\n  File \"meet.py\", line 3, in <module>\nKeyError: 'meeting'",
        "# Meeting notes\n\n- [ ] agenda\n- [x] **minutes**\n\n> quoted", "| a | b |\n|---|---|\n| 1 | 2 |",
        "Mail from Paul: the meeting moved", "mail", "MAIL", "Màíl", "meetng (a typo on purpose)", "eeting",
        "m", "me", "the", "The quick brown fox jumps over the lazy dog", "Lorem ipsum dolor sit amet, consectetur",
        "Ceci est une copie en français avec des accents : àâçéèêëîïôûùüÿœæ", "naïve café résumé coöperate",
    ]
    let links = [
        "https://example.com", "https://example.com/meeting?id=42&utm_source=mail#notes",
        "https://xn--bcher-kva.example/bücher", "https://example.com/" + String(repeating: "path/", count: 400),
        "mailto:team@example.com?subject=meeting", "file:///Users/me/Desktop/meeting%20notes.txt",
        "ftp://files.example.com/pub", "http://localhost:6420/?q=meeting", "https://github.com/getpastille/pastille/pull/68",
        "pastille://open?board=favoris",
    ]
    let files = [
        ["/Users/me/Desktop/meeting notes.pdf"], ["/Users/me/Documents/Réunion été.key", "/Users/me/Documents/b.txt"],
        ["/tmp/gone-\(UUID().uuidString).txt"], ["/Users/me/" + String(repeating: "deep/", count: 60) + "file.swift"],
        ["/Volumes/USB/日本語.png"],
    ]
    let now = Date().timeIntervalSince1970 * 1000
    let apps = [["name": "Mail", "bundle": "com.apple.mail"], ["name": "Safari", "bundle": "com.apple.Safari"],
                ["name": "Terminal", "bundle": "com.apple.Terminal"], ["name": "Xcode", "bundle": "com.apple.dt.Xcode"]]
    var items: [[String: Any]] = []
    func add(_ kind: String, _ text: String, _ extra: [String: Any] = [:]) {
        let i = items.count
        let base: [String: Any] = ["id": "e\(i)", "kind": kind, "text": text, "hash": "edge\(i)",
                                   "createdAt": now - Double(i) * 420_000, "app": apps[i % apps.count]]
        items.append(base.merging(extra) { _, new in new })
    }
    for text in texts { add(text.contains("func ") || text.contains("=>") ? "code" : "text", text) }
    for url in links { add("link", url, ["uris": [url], "source": ["title": "A page", "url": url]]) }
    for paths in files { add("file", paths.joined(separator: "\n"), ["files": paths]) }
    for n in 0..<3 {
        let path = images.appendingPathComponent("edge\(n).png")
        try png.write(to: path)
        add("image", "", ["imagePath": path.path, "ocrText": n == 0 ? "" : "Meeting \(n)\nRéglée"])
    }
    add("image", "", ["imagePath": images.appendingPathComponent("gone.png").path, "ocrText": "an image whose file is gone"])
    add("text", "Meeting in bold", ["html": "<b>Meeting</b> in <i>bold</i>", "rtf": "{\\rtf1 Meeting}"])
    add("text", "starred and pasted a lot", ["starred": true, "uses": 999, "usedAt": now])
    add("text", "copied many times", ["copies": 50])
    var filler = 0
    while items.count < edgeCaseCopies {
        filler += 1
        add("text", "Note \(filler): \(["meeting", "mail", "git", "café", "日本"][filler % 5]) \(String(repeating: "word ", count: filler * 7))")
    }
    let state: [String: Any] = ["items": items, "boards": [["id": "favoris", "name": "Favoris", "items": []]], "stack": []]
    try JSONSerialization.data(withJSONObject: state).write(to: dir.appendingPathComponent("state.json"))
}

private let edgeCaseCopies = 100

@MainActor @Test func aHundredDifferentCopiesOpenAndTypeWithinBudget() throws {
    // Calibrated first, apart from what is timed.
    let scale = scale
    _ = NSApplication.shared
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("pastille-budget-\(UUID().uuidString)")
    try edgeCaseHistory(in: dir)
    let backend = try Backend(store: Store(dir: dir, key: nil))
    let host = try PaletteHost(script: paletteScript(), backend: backend)
    backend.host = host
    host.start()
    // Loaded once the list stops growing: a favourite and a few copies the history folds show elsewhere.
    let deadline = Date().addingTimeInterval(30)
    var shown = -1
    while Date() < deadline {
        spin(0.2)
        let rows = try host.view(rows: 0..<1).rowCount
        if rows > 0, rows == shown { break }
        shown = rows
    }
    #expect(shown >= edgeCaseCopies * 9 / 10, "the history shows \(shown) rows of its \(edgeCaseCopies) copies")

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
    for query in ["m", "me", "mee", "meeting", "meetng", "git checkout", "mail", "é", "e\u{301}", "👨‍👩‍👧‍👦",
                  "مرحبا", "日本", "type:image", "(.*", "x", "zzzz"] {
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
