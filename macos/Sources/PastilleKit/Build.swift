// SPDX-License-Identifier: MIT
// Which copy of Pastille this is, from its bundle identifier: the released app, Pastille Dev, or
// Pastille Bench (benchmarks/pastille.sh), which runs beside the installed app without touching it.

import Foundation

public enum Build: Equatable {
    case released, dev, bench

    public init(bundle: String?) {
        switch bundle {
        case ownBundle + "-dev": self = .dev
        case ownBundle + "-bench": self = .bench
        default: self = .released
        }
    }

    /// Dev and Bench keep their history key in a file next to their history: they never ask for
    /// the keychain, and never read the installed app's key.
    public var keyInFile: Bool { self != .released }

    /// Bench records the copies of its own pasteboard, never the person's: a benchmark fills it
    /// while the person keeps copying and pasting.
    public var pasteboardName: String? { self == .bench ? ownBundle + "-bench" : nil }
}
