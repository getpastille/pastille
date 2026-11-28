import Foundation
import Testing
@testable import PastilleKit

/// The bundled engine, built by macos/scripts/bundle-engine.sh before the tests.
func bundledEngine() throws -> Engine {
    let url = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("build/engine.js")
    return try Engine(script: String(contentsOf: url, encoding: .utf8))
}

@Test func theSharedCoreRunsWithoutAWebView() throws {
    let engine = try bundledEngine()
    try engine.load(stateJSON: "", settingsJSON: #"{"lang":"fr"}"#)
    _ = try engine.addClip(json: #"{"kind":"text","text":"https://shop.example/?id=7&utm_source=x","hash":"h1"}"#, id: "a")
    let rows = try engine.rows(query: "")
    #expect(rows.first == .section(title: "Aujourd’hui"))
    guard case .item(let row) = rows.last else { Issue.record("no copy listed"); return }
    #expect(row.id == "a" && row.number == 1 && row.kind == "link")
    #expect(try engine.paste(id: "a", original: false)?.text == "https://shop.example/?id=7")
    #expect(engine.word("search.placeholder").contains("Chercher"))
}

@Test func aBrokenCallReportsItsError() throws {
    let engine = try bundledEngine()
    #expect(throws: EngineError.self) { try engine.load(stateJSON: "", settingsJSON: "not json") }
}

@Test func aScriptWithoutTheEngineIsRefused() {
    #expect(throws: EngineError.self) { try Engine(script: "var x = 1;") }
}
