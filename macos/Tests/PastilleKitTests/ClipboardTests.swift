import AppKit
import Testing
@testable import PastilleKit

/// A private pasteboard: the user's clipboard is never touched.
func privateBoard() -> Clipboard { Clipboard(NSPasteboard(name: .init("pastille-test-\(UUID().uuidString)"))) }

@Test func aPasswordManagerCopyIsRefused() {
    let s = Snapshot(types: ["public.utf8-plain-text", "org.nspasteboard.ConcealedType"])
    #expect(refusal(s, CaptureRules()) == .secret)
}

@Test func anExcludedAppAndAPauseAreRespected() {
    let s = Snapshot(app: SourceApp(name: "Bank", bundle: "com.bank"))
    #expect(refusal(s, CaptureRules(excluded: ["com.bank"])) == .excluded)
    #expect(refusal(s, CaptureRules()) == nil)
    #expect(CaptureRules(pausedUntil: Date().timeIntervalSince1970 * 1000 + 60_000).paused(at: Date()))
    #expect(!CaptureRules(pausedUntil: 1).paused(at: Date()))
}

@Test func blankAndHugeTextsAreNotKept() {
    #expect(textClip("  \n") == nil)
    #expect(textClip(String(repeating: "a", count: 200_001)) == nil)
    #expect(textClip("hello")?.hash == sha256Hex(Data("hello".utf8)))
}

@Test func filesCopiedInTheFinderAreOneCopyNamedAfterThem() {
    let clip = filesClip(["/Users/me/a.pdf", "/Users/me/b.png"])
    #expect(clip?.text == "a.pdf, b.png" && clip?.files?.count == 2)
}

@Test func richTextAndItsPageAreReadAndOwnWritesAreRecognised() throws {
    let pb = privateBoard()
    pb.board.clearContents()
    pb.board.setString("Bold words", forType: .string)
    pb.board.setString("<b>Bold</b> words", forType: .html)
    pb.board.setString("https://example.org/page", forType: chromiumSourceURL)
    let s = pb.snapshot(front: nil)
    let clip = pb.read(s) { _, _ in nil }
    #expect(clip?.text == "Bold words" && clip?.html == "<b>Bold</b> words")
    #expect(clip?.source?.url == "https://example.org/page")
    #expect(!s.own)
    try pb.write(PasteContent(text: "pasted", html: "<i>pasted</i>"))
    #expect(pb.snapshot(front: nil).own)
    #expect(pb.board.string(forType: .html) == "<i>pasted</i>")
}

@Test func filesGoBackAsFiles() throws {
    let pb = privateBoard()
    try pb.write(PasteContent(text: "a.txt", files: ["/tmp/a.txt"]))
    #expect(pb.snapshot(front: nil).files == ["/tmp/a.txt"])
}
