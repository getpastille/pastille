import Foundation
import Testing
@testable import PastilleKit

/// The clip of the latest paste, as the palette sent it.
func lastPasted(_ backend: FakeBackend) -> [String: Any]? {
    backend.asked.last { $0.0 == "paste" }?.1["clip"] as? [String: Any]
}

/// The same text copied twice, rich in Mail then plain in Safari: one row, found by either app, and
/// pasted with the formatting of the first copy.
@MainActor @Test func aCopyMadeAgainIsOneRowThatKeepsItsFormattingAndItsApps() throws {
    let backend = FakeBackend()
    let mail = ["name": "Mail", "bundle": "com.apple.mail"]
    let safari = ["name": "Safari", "bundle": "com.apple.Safari"]
    backend.waiting = [copy("Invoice 42", ago: 60).merging(["app": mail, "html": "<b>Invoice 42</b>"]) { a, _ in a },
                       copy("other", ago: 30),
                       copy("Invoice 42").merging(["app": safari]) { a, _ in a }]
    let host = try startedHost(backend)
    settle()
    let rows = items(try host.view())
    #expect(rows.map(\.title) == ["Invoice 42", "other"])
    #expect(rows.first?.detail.contains("Safari") == true)
    host.setQuery("app:mail")
    #expect(items(try host.view()).map(\.title) == ["Invoice 42"])
    #expect(host.key(Press(key: "Enter")))
    settle()
    #expect(lastPasted(backend)?["html"] as? String == "<b>Invoice 42</b>")
}
