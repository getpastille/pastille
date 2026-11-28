import Foundation
import Testing
@testable import PastilleKit

@Test func appleVisionReadsTheTextOfAnImageLineByLine() throws {
    let png = try Data(contentsOf: fixtures.appendingPathComponent("ocr-text.png"))
    let lines = OCR.text(png: png).split(separator: "\n")
    #expect(lines.count == 2)
    #expect(lines.first?.contains("Facture") == true && lines.first?.contains("2026-118") == true)
    #expect(lines.last?.contains("novembre") == true)
    #expect(OCR.text(png: Data("not an image".utf8)) == "")
}

@Test func theLoginAgentRestartsAfterACrashOnlyAndLogs() {
    let p = LoginAgent.plist(executable: "/Applications/A & B.app/Contents/MacOS/Pastille", log: "/Users/me/Library/Logs/Pastille.log")
    #expect(p.contains("<string>/Applications/A &amp; B.app/Contents/MacOS/Pastille</string>"))
    #expect(p.contains("<key>SuccessfulExit</key>\n    <false/>"))
    #expect(p.contains("<key>StandardErrorPath</key>\n  <string>/Users/me/Library/Logs/Pastille.log</string>"))
    #expect(p.contains("--hidden"))
}

@Test func settingsComeFromTheEngineNormalised() throws {
    let engine = try bundledEngine()
    try engine.load(stateJSON: "", settingsJSON: #"{"lang":"de","keepDays":3,"excludedApps":[{"name":"Bank","bundle":"com.bank"}]}"#)
    let s = try Settings.decode(try engine.settingsJSON())
    #expect(s.lang == "en" && s.keepDays == 0 && s.openShortcut == "Cmd+Shift+V")
    #expect(s.captureRules.excluded == ["com.bank"])
    #expect(prettyShortcut("Cmd+Shift+V") == "⌘⇧V")
}
