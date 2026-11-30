// SPDX-License-Identifier: MIT
// The sealed format of everything Pastille writes about copies, the same as the Rust app's
// (linux/lib/seal.js, and the former Rust app's), so that one reads what the other wrote: "PASTILLE1\n", then a
// 12-byte nonce, the ciphertext and its 16-byte tag. ChaCha20-Poly1305 with the history key.

import CryptoKit
import Foundation

public enum SealError: Error {
    case noKey
}

public struct Sealer {
    public static let magic = Data("PASTILLE1\n".utf8)
    private let key: SymmetricKey?

    /// Without a key (the keychain refused), nothing can be sealed: what was sealed stays closed,
    /// and nothing is ever written in clear in its place.
    public init(key: Data?) {
        self.key = key.map(SymmetricKey.init(data:))
    }

    public var hasKey: Bool { key != nil }

    public static func isSealed(_ data: Data) -> Bool { data.starts(with: magic) }

    public func seal(_ plain: Data) throws -> Data {
        guard let key else { throw SealError.noKey }
        return Self.magic + (try ChaChaPoly.seal(plain, using: key)).combined
    }

    /// The plain bytes; bytes that were never sealed come back as they are.
    public func open(_ data: Data) throws -> Data {
        guard Self.isSealed(data) else { return data }
        guard let key else { throw SealError.noKey }
        let box = try ChaChaPoly.SealedBox(combined: data.dropFirst(Self.magic.count))
        return try ChaChaPoly.open(box, using: key)
    }
}
