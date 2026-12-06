// SPDX-License-Identifier: MIT
// Where this copy of Pastille comes from. The GitHub build updates itself (Sparkle) and writes its
// own LaunchAgent. The Mac App Store build runs in the App Sandbox, which macOS tells it through
// the container's name in its environment: the App Store updates it, and it opens at login only
// through SMAppService, once the person asks (App Review 2.4.5).

import Foundation

public enum Channel: Equatable {
    case github, appStore

    public init(environment: [String: String]) {
        self = environment["APP_SANDBOX_CONTAINER_ID"] == nil ? .github : .appStore
    }

    public static let current = Channel(environment: ProcessInfo.processInfo.environment)

    public var opensAtLoginByDefault: Bool {
        switch self {
        case .github: true
        case .appStore: false
        }
    }
}
