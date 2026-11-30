// SPDX-License-Identifier: MIT
// Opening at login, as the former Tauri app did it: a LaunchAgent opens
// Pastille at login and reopens it if it stops abnormally; quitting from the menu (exit 0) leaves
// it closed until the next login. What Pastille reports goes to ~/Library/Logs/Pastille.log.

import Foundation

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

    /// The agent has a single name: only the released app may write or remove it, never a
    /// development or benchmark build running beside it.
    public static func manages(bundle: String?) -> Bool { bundle == ownBundle }

    /// Writes or removes the LaunchAgent; only an installed app (inside a .app) registers itself.
    public static func apply(enabled: Bool, executable: String = Bundle.main.executablePath ?? "",
                             bundle: String? = Bundle.main.bundleIdentifier) throws {
        guard manages(bundle: bundle) else { return }
        let fm = FileManager.default
        guard enabled else {
            if fm.fileExists(atPath: plistURL.path) { try fm.removeItem(at: plistURL) }
            return
        }
        guard executable.contains(".app/Contents/MacOS/") else { return }
        let wanted = plist(executable: executable, log: logURL.path)
        if (try? String(contentsOf: plistURL, encoding: .utf8)) == wanted { return }
        try fm.createDirectory(at: plistURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        try wanted.write(to: plistURL, atomically: true, encoding: .utf8)
    }
}
