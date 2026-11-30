import Foundation
import Testing
@testable import PastilleKit

let fixtures = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures")

/// Sealed outside Swift (Node's ChaCha20-Poly1305, OpenSSL) in the format the Rust app writes:
/// "PASTILLE1\n", a 12-byte nonce, the ciphertext and its tag. Key: 32 bytes of 7.
@Test func aHistorySealedByTheRustAppOpens() throws {
    let sealed = try Data(contentsOf: fixtures.appendingPathComponent("sealed.bin"))
    let plain = try Sealer(key: Data(repeating: 7, count: 32)).open(sealed)
    #expect(String(decoding: plain, as: UTF8.self) == #"{"items":[],"sealed":"by the Rust format"}"#)
}

@Test func whatSwiftSealsOpensAgainAndHidesTheText() throws {
    let sealer = Sealer(key: Data(repeating: 9, count: 32))
    let sealed = try sealer.seal(Data("a secret note".utf8))
    #expect(sealed.starts(with: Data("PASTILLE1\n".utf8)))
    #expect(sealed.range(of: Data("secret".utf8)) == nil)
    #expect(try sealer.open(sealed) == Data("a secret note".utf8))
}

@Test func dataNeverSealedComesBackAsItIs() throws {
    #expect(try Sealer(key: Data(repeating: 1, count: 32)).open(Data("{}".utf8)) == Data("{}".utf8))
}

@Test func aWrongKeyIsRefused() throws {
    let sealed = try Sealer(key: Data(repeating: 1, count: 32)).seal(Data("x".utf8))
    #expect(throws: (any Error).self) { try Sealer(key: Data(repeating: 2, count: 32)).open(sealed) }
}

@Test func withoutAKeyNothingIsSealedInClear() {
    #expect(throws: SealError.noKey) { try Sealer(key: nil).seal(Data("a secret".utf8)) }
}
