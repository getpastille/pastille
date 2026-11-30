// SPDX-License-Identifier: MIT
// Times what a person waits for, from the outside and the same way for every app, by watching the
// windows macOS puts on screen (CGWindowList, polled every millisecond):
//   startup <app path>             launch → the app's menu bar item is on screen
//   palette <bundle id> <hotkey>   shortcut pressed → a window of the app of at least 150×150 pt is on screen
//   search <bundle id> <hotkey> <query> <expected>   the palette open, the query typed → a text the app
//                                  shows to accessibility contains <expected>
// Each prints one duration in milliseconds. A hotkey is written like "shift+cmd+v".

import AppKit

let timeout: TimeInterval = 10

func windows(of pid: pid_t) -> [[String: Any]] {
    let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
    return all.filter { ($0[kCGWindowOwnerPID as String] as? pid_t) == pid }
}

func size(_ window: [String: Any]) -> (width: Double, height: Double) {
    let bounds = window[kCGWindowBounds as String] as? [String: Double] ?? [:]
    return (bounds["Width"] ?? 0, bounds["Height"] ?? 0)
}

/// A menu bar item: at the status window level, and no taller than the menu bar. Some apps (Maccy)
/// show their history at that same level, so the height tells them apart.
func isMenuBarItem(_ window: [String: Any]) -> Bool {
    (window[kCGWindowLayer as String] as? Int) == Int(CGWindowLevelForKey(.statusWindow)) && size(window).height <= 50
}

func isLarge(_ window: [String: Any]) -> Bool {
    size(window).width >= 150 && size(window).height >= 150
}

/// Milliseconds until `done` holds, or nil after the timeout.
func wait(since start: DispatchTime, until done: () -> Bool) -> Double? {
    while Double(DispatchTime.now().uptimeNanoseconds - start.uptimeNanoseconds) / 1e9 < timeout {
        if done() { return Double(DispatchTime.now().uptimeNanoseconds - start.uptimeNanoseconds) / 1e6 }
        usleep(1000)
    }
    return nil
}

func keyCode(_ key: String) -> CGKeyCode? {
    let codes: [String: CGKeyCode] = ["a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9,
                                      "b": 11, "q": 12, "w": 13, "e": 14, "r": 15, "y": 16, "t": 17, "o": 31,
                                      "u": 32, "i": 34, "p": 35, "l": 37, "j": 38, "k": 40, "n": 45, "m": 46, "escape": 53,
                                      "1": 18, "2": 19, "3": 20, "4": 21, "5": 23, "6": 22, "7": 26, "8": 28, "9": 25, "0": 29]
    return codes[key]
}

func press(_ hotkey: String) -> Bool {
    let parts = hotkey.lowercased().split(separator: "+").map(String.init)
    guard let key = parts.last, let code = keyCode(key) else { return false }
    let flags: CGEventFlags = parts.dropLast().reduce([]) { flags, name in
        switch name {
        case "shift": return flags.union(.maskShift)
        case "cmd": return flags.union(.maskCommand)
        case "alt", "option": return flags.union(.maskAlternate)
        case "ctrl", "control": return flags.union(.maskControl)
        default: return flags
        }
    }
    for down in [true, false] {
        guard let event = CGEvent(keyboardEventSource: nil, virtualKey: code, keyDown: down) else { return false }
        event.flags = flags
        event.post(tap: .cghidEventTap)
    }
    return true
}

/// Whether a text the app exposes to accessibility (VoiceOver reads the same) contains `expected`.
func accessibleText(_ element: AXUIElement, contains expected: String, depth: Int) -> Bool {
    guard depth < 40 else { return false }
    for attribute in [kAXValueAttribute, kAXTitleAttribute, kAXDescriptionAttribute] {
        var value: CFTypeRef?
        if AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success,
           let text = value as? String, text.contains(expected) { return true }
    }
    var children: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &children) == .success,
          let list = children as? [AXUIElement] else { return false }
    return list.prefix(60).contains { accessibleText($0, contains: expected, depth: depth + 1) }
}

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data("\(message)\n".utf8))
    exit(1)
}

let args = CommandLine.arguments
switch args.count > 1 ? args[1] : "" {
case "startup" where args.count == 3:
    // macOS 26 draws menu bar items itself: the app's item is found through accessibility
    // (its extras menu bar), the process through its name, with no run loop needed.
    guard let bundle = Bundle(path: args[2]), let name = bundle.executableURL?.lastPathComponent else { fail("no app at \(args[2])") }
    let pidOf = { () -> pid_t? in
        var pids = [pid_t](repeating: 0, count: 4096)
        let count = Int(proc_listallpids(&pids, Int32(pids.count * MemoryLayout<pid_t>.size)))
        return pids.prefix(max(count, 0)).first { pid in
            var buffer = [CChar](repeating: 0, count: 256)
            return proc_name(pid, &buffer, UInt32(buffer.count)) > 0 && String(cString: buffer) == name
        }
    }
    // Ready: the app's event loop answers (its role, asked through accessibility). The same signal for
    // every app, AppKit or Qt; macOS 26 draws menu bar items itself, so they cannot tell.
    let hasMenuBarItem = { () -> Bool in
        guard let pid = pidOf() else { return false }
        var role: CFTypeRef?
        return AXUIElementCopyAttributeValue(AXUIElementCreateApplication(pid), kAXRoleAttribute as CFString, &role) == .success
    }
    guard pidOf() == nil else { fail("\(name) is already running") }
    let start = DispatchTime.now()
    let launcher = Process()
    launcher.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    launcher.arguments = ["-g", "-a", args[2]]
    do { try launcher.run() } catch { fail("cannot launch \(args[2])") }
    guard let ms = wait(since: start, until: hasMenuBarItem) else { fail("no answer within \(timeout) s") }
    print(String(format: "%.1f", ms))
case "palette" where args.count == 4:
    guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: args[2]).first else { fail("\(args[2]) is not running") }
    let pid = app.processIdentifier
    guard !windows(of: pid).contains(where: isLarge) else { fail("a window of \(args[2]) is already open") }
    let start = DispatchTime.now()
    guard press(args[3]) else { fail("unknown hotkey \(args[3])") }
    guard let ms = wait(since: start, until: { windows(of: pid).contains(where: isLarge) }) else { fail("no window within \(timeout) s") }
    print(String(format: "%.1f", ms))
    usleep(300_000)
    _ = press("escape")
    _ = wait(since: DispatchTime.now(), until: { !windows(of: pid).contains(where: isLarge) })
case "search" where args.count == 6:
    guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: args[2]).first else { fail("\(args[2]) is not running") }
    let pid = app.processIdentifier
    guard press(args[3]) else { fail("unknown hotkey \(args[3])") }
    guard wait(since: DispatchTime.now(), until: { windows(of: pid).contains(where: isLarge) }) != nil else { fail("no window") }
    usleep(500_000)
    let query = args[4], expected = args[5]
    let root = AXUIElementCreateApplication(pid)
    var found: CFTypeRef?
    AXUIElementCopyAttributeValue(root, kAXWindowsAttribute as CFString, &found)
    let appWindows = found as? [AXUIElement] ?? []
    let shown = { appWindows.contains { accessibleText($0, contains: expected, depth: 0) } }
    guard !shown() else { fail("\(expected) is shown before the search") }
    // The query is typed as one burst, as a fast typist does; the clock starts at the first key.
    let start = DispatchTime.now()
    for character in query { guard press(String(character)) else { fail("cannot type \(character)") } }
    let ms = wait(since: start, until: shown)
    usleep(200_000)
    _ = press("escape")
    usleep(200_000)
    _ = press("escape")
    guard let ms else { fail("\(expected) not shown within \(timeout) s") }
    print(String(format: "%.1f", ms))
default:
    fail("usage: timing.swift startup <app path> | palette <bundle id> <hotkey> | search <bundle id> <hotkey> <query> <expected>")
}
