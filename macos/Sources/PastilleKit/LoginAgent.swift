// SPDX-License-Identifier: MIT
// Opening at login, as the former Tauri app did it: a LaunchAgent opens
// Pastille at login and reopens it if it stops abnormally; quitting from the menu (exit 0) leaves
// it closed until the next login. The GitHub build writes the agent into ~/Library/LaunchAgents
// and reports to ~/Library/Logs/Pastille.log. The sandbox keeps the App Store build out of both:
// it carries the agent inside the app (Resources/login-agent.plist) and SMAppService registers it.

import Foundation
import ServiceManagement

public enum LoginAgent {
    public static let label = "io.github.perloudo.pastille"

    static var home: URL { FileManager.default.homeDirectoryForCurrentUser }
    public static var plistURL: URL { home.appendingPathComponent("Library/LaunchAgents/\(label).plist") }
    public static var logURL: URL { home.appendingPathComponent("Library/Logs/Pastille.log") }

    static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
    }

    public static func plist(executable: String, log: String) -> String {
        """
        <?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
        <plist version="1.0">
        <dict>
          <key>Label</key>
          <string>\(label)</string>
          <key>ProgramArguments</key>
          <array>
            <string>\(escape(executable))</string>
            <string>--hidden</string>
          </array>
          <key>RunAtLoad</key>
          <true/>
          <key>KeepAlive</key>
          <dict>
            <key>SuccessfulExit</key>
            <false/>
          </dict>
          <key>ThrottleInterval</key>
          <integer>5</integer>
          <key>ProcessType</key>
          <string>Interactive</string>
          <key>StandardErrorPath</key>
          <string>\(escape(log))</string>
        </dict>
        </plist>

        """
    }

    /// The GitHub agent has a single name: only the released app may write or remove it, never a
    /// development or benchmark build running beside it. A bundled agent is named after its app.
    public static func manages(bundle: String?, channel: Channel) -> Bool {
        switch channel {
        case .github: bundle == ownBundle
        case .appStore: bundle != nil
        }
    }

    /// The agent's file in the App Store build, in Contents/Library/LaunchAgents.
    public static func bundledPlistName(bundle: String) -> String { "\(bundle).plist" }

    /// Registers or removes the agent; only an installed app (inside a .app) registers itself.
    public static func apply(enabled: Bool, channel: Channel, executable: String = Bundle.main.executablePath ?? "",
                             bundle: String? = Bundle.main.bundleIdentifier) throws {
        guard let bundle, manages(bundle: bundle, channel: channel) else { return }
        if enabled, !executable.contains(".app/Contents/MacOS/") { return }
        switch channel {
        case .github: try writeAgent(enabled: enabled, executable: executable)
        case .appStore: try registerBundledAgent(enabled: enabled, bundle: bundle)
        }
    }

    private static func registerBundledAgent(enabled: Bool, bundle: String) throws {
        guard #available(macOS 13, *) else { throw LoginAgentError.needsMacOS13 }
        let agent = SMAppService.agent(plistName: bundledPlistName(bundle: bundle))
        let registered = agent.status == .enabled || agent.status == .requiresApproval
        guard enabled != registered else { return }
        if enabled { try agent.register() } else { try agent.unregister() }
    }

    private static func writeAgent(enabled: Bool, executable: String) throws {
        let fm = FileManager.default
        guard enabled else {
            if fm.fileExists(atPath: plistURL.path) { try fm.removeItem(at: plistURL) }
            return
        }
        let wanted = plist(executable: executable, log: logURL.path)
        if (try? String(contentsOf: plistURL, encoding: .utf8)) == wanted { return }
        try fm.createDirectory(at: plistURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try wanted.write(to: plistURL, atomically: true, encoding: .utf8)
    }
}

public enum LoginAgentError: Error {
    /// SMAppService came with macOS 13; the App Store build asks for it (LSMinimumSystemVersion).
    case needsMacOS13
}
