// SPDX-License-Identifier: MIT
// The key that seals the history, in the login keychain: the same item as the Rust app's
// (service io.github.perloudo.pastille, account history-key, 32 bytes in hex), created once.

import Foundation
import Security

public enum Keychain {
    static let service = "io.github.perloudo.pastille"
    static let account = "history-key"

    /// The history key; nil when the keychain refuses, and the history then stays in memory only.
    public static func historyKey() -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
        ]
        var found: CFTypeRef?
        switch SecItemCopyMatching(query as CFDictionary, &found) {
        case errSecSuccess:
            return (found as? Data).flatMap { Hex.decode(String(decoding: $0, as: UTF8.self)) }.flatMap { $0.count == 32 ? $0 : nil }
        case errSecItemNotFound:
            return create()
        case let status:
            Log.error("keychain: \(status); the history stays in memory only")
            return nil
        }
    }

    private static func create() -> Data? {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return nil }
        let key = Data(bytes)
        let item: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecValueData as String: Data(Hex.encode(key).utf8),
        ]
        let status = SecItemAdd(item as CFDictionary, nil)
        guard status == errSecSuccess else {
            Log.error("keychain: \(status); the history stays in memory only")
            return nil
        }
        return key
    }
}

public enum Hex {
    public static func encode(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }

    public static func decode(_ hex: String) -> Data? {
        let chars = Array(hex.utf8)
        guard chars.count % 2 == 0 else { return nil }
        var out = Data(capacity: chars.count / 2)
        for i in stride(from: 0, to: chars.count, by: 2) {
            guard let byte = UInt8(String(decoding: chars[i...i + 1], as: UTF8.self), radix: 16) else { return nil }
            out.append(byte)
        }
        return out
    }
}
