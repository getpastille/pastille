// SPDX-License-Identifier: MIT
// Pastille's messages go to stderr, which launchd sends to ~/Library/Logs/Pastille.log.

import Foundation

public enum Log {
    public static func info(_ message: String) { write("pastille: \(message)") }
    public static func error(_ message: String) { write("pastille: \(message)") }

    private static func write(_ line: String) {
        FileHandle.standardError.write(Data("\(line)\n".utf8))
    }
}
