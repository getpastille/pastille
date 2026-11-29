// SPDX-License-Identifier: MIT
// Whether this copy of Pastille looks for updates. Only a released build does: it carries the
// feed (an https address) and the public key every update must be signed with. The dev app and
// `swift run` carry neither, and never update.

import Foundation

public enum UpdatePolicy {
    public static func enabled(info: [String: Any], bundle: String) -> Bool {
        guard !bundle.hasSuffix("-dev"),
              let feed = info["SUFeedURL"] as? String, URL(string: feed)?.scheme == "https",
              let key = info["SUPublicEDKey"] as? String, !key.isEmpty else { return false }
        return true
    }
}
