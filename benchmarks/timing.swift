// SPDX-License-Identifier: MIT
// Times what a person waits for, from the outside and the same way for every app, by watching the
// windows macOS puts on screen (CGWindowList, polled every millisecond):
//   startup <app path> [arg…]      launch (with its arguments) → the app's event loop answers
//   away                           seconds since the last input; fails if the screen is locked or asleep
//   palette <bundle id> <hotkey>   shortcut pressed → a window of the app of at least 150×150 pt is on screen
//   search <bundle id> <hotkey> <query>   the palette open, the query typed in one burst → the list
//                                  under the search field stops changing (screen captures, 400 ms still)
// Each prints one duration in milliseconds. A hotkey is written like "shift+cmd+v".

import AppKit
import Carbon
import ImageIO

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

/// The key (and whether with Shift) that types `character` on the keyboard in use: a key code is a
/// place on the keyboard, and on a French (AZERTY) Mac the keys of "185" without Shift type "&!(".
func keyFor(_ character: Character) -> (code: CGKeyCode, shift: Bool)? {
    guard let source = TISCopyCurrentKeyboardLayoutInputSource()?.takeRetainedValue(),
          let pointer = TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData) else { return nil }
    let data = Unmanaged<CFData>.fromOpaque(pointer).takeUnretainedValue() as Data
    return data.withUnsafeBytes { raw -> (CGKeyCode, Bool)? in
        let layout = raw.bindMemory(to: UCKeyboardLayout.self).baseAddress!
        for shift in [false, true] {
            // The keypad (65-92) is left out: apps read its digits as keys, not as text.
            for code in 0..<128 where !(65...92).contains(code) {
                var dead: UInt32 = 0, length = 0
                var chars = [UniChar](repeating: 0, count: 4)
                let modifiers: UInt32 = shift ? UInt32(shiftKey >> 8) & 0xFF : 0
                guard UCKeyTranslate(layout, UInt16(code), UInt16(kUCKeyActionDown), modifiers, UInt32(LMGetKbdType()),
                                     OptionBits(kUCKeyTranslateNoDeadKeysBit), &dead, 4, &length, &chars) == noErr else { continue }
                if String(utf16CodeUnits: chars, count: length) == String(character) { return (CGKeyCode(code), shift) }
            }
        }
        return nil
    }
}

/// Types text key by key, with the keys of the keyboard in use.
func type(_ text: String) -> Bool {
    for character in text {
        guard let key = keyFor(character) else { return false }
        for down in [true, false] {
            guard let event = CGEvent(keyboardEventSource: nil, virtualKey: key.code, keyDown: down) else { return false }
            if key.shift { event.flags = .maskShift }
            event.post(tap: .cghidEventTap)
        }
    }
    return true
}

/// The lower part of a window (under its search field), as bytes, captured from the screen. The
/// capture call is looked up at run time: macOS 26's SDK no longer declares it.
func listImage(of window: [String: Any]) -> Data? {
    typealias Capture = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
    guard let symbol = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage"),
          let id = window[kCGWindowNumber as String] as? UInt32,
          let bounds = window[kCGWindowBounds as String] as? [String: Double] else { return nil }
    let capture = unsafeBitCast(symbol, to: Capture.self)
    let x = bounds["X"] ?? 0, y = bounds["Y"] ?? 0, w = bounds["Width"] ?? 0, h = bounds["Height"] ?? 0
    let lower = CGRect(x: x, y: y + h * 0.3, width: w, height: h * 0.7)
    // optionIncludingWindow (1 << 3), boundsIgnoreFraming (1 << 0) | nominalResolution (1 << 4)
    guard let image = capture(lower, 1 << 3, id, 1 << 0 | 1 << 4)?.takeRetainedValue(),
          let data = image.dataProvider?.data else { return nil }
    return data as Data
}

/// Whether two captures of the list differ in a way a person sees: more than 0.1 % of the pixels
/// changed by more than 16 levels. A translucent window (Pastille's blurs what lies behind it) shows
/// faint changes of the desktop behind; counted, they would make it look slower than it is.
func visiblyDifferent(_ a: Data, _ b: Data) -> Bool {
    guard a.count == b.count else { return true }
    var changed = 0
    let limit = a.count / 4 / 1000
    return a.withUnsafeBytes { x in
        b.withUnsafeBytes { y in
            let p = x.bindMemory(to: UInt8.self), q = y.bindMemory(to: UInt8.self)
            var i = 0
            while i + 3 < p.count {
                if abs(Int(p[i]) - Int(q[i])) > 16 || abs(Int(p[i + 1]) - Int(q[i + 1])) > 16 || abs(Int(p[i + 2]) - Int(q[i + 2])) > 16 {
                    changed += 1
                    if changed > limit { return true }
                }
                i += 4
            }
            return false
        }
    }
}

/// With TRACE_DIR set, each changed frame of a timed search is saved there as `<ms>.png`, the whole
/// window, to see what changed and when.
func traceFrame(of window: [String: Any], at ms: Double) {
    guard let dir = ProcessInfo.processInfo.environment["TRACE_DIR"],
          let symbol = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage"),
          let id = window[kCGWindowNumber as String] as? UInt32 else { return }
    typealias Capture = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?
    guard let image = unsafeBitCast(symbol, to: Capture.self)(.null, 1 << 3, id, 1 << 0)?.takeRetainedValue() else { return }
    let url = URL(fileURLWithPath: dir).appendingPathComponent(String(format: "%07.1f.png", ms)) as CFURL
    guard let file = CGImageDestinationCreateWithURL(url, "public.png" as CFString, 1, nil) else { return }
    CGImageDestinationAddImage(file, image, nil)
    CGImageDestinationFinalize(file)
}

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data("\(message)\n".utf8))
    exit(1)
}

let args = CommandLine.arguments
switch args.count > 1 ? args[1] : "" {
case "startup" where args.count >= 3:  // what follows the app is passed to it ("--hidden")
    // Ready when the app's event loop answers (its role, asked through accessibility): the same signal
    // for every app, AppKit or Qt. macOS 26 draws menu bar items itself, so they cannot tell, and some
    // apps (CopyQ) run a helper process of the same name that never answers.
    guard let bundle = Bundle(path: args[2]), let name = bundle.executableURL?.lastPathComponent else { fail("no app at \(args[2])") }
    // By the executable's full path, not its name: Pastille Bench and the installed Pastille share
    // the name "Pastille".
    let executable = URL(fileURLWithPath: args[2]).standardizedFileURL.appendingPathComponent("Contents/MacOS/\(name)").path
    let pidsOf = { () -> [pid_t] in
        var pids = [pid_t](repeating: 0, count: 4096)
        let count = Int(proc_listallpids(&pids, Int32(pids.count * MemoryLayout<pid_t>.size)))
        return pids.prefix(max(count, 0)).filter { pid in
            var buffer = [CChar](repeating: 0, count: 4096)
            return proc_pidpath(pid, &buffer, UInt32(buffer.count)) > 0 && String(cString: buffer) == executable
        }
    }
    let answers = { () -> Bool in
        pidsOf().contains { pid in
            var role: CFTypeRef?
            return AXUIElementCopyAttributeValue(AXUIElementCreateApplication(pid), kAXRoleAttribute as CFString, &role) == .success
        }
    }
    guard pidsOf().isEmpty else { fail("\(name) is already running") }
    let start = DispatchTime.now()
    let launcher = Process()
    launcher.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    launcher.arguments = ["-g", "-a", args[2]] + (args.count > 3 ? ["--args"] + args[3...] : [])
    do { try launcher.run() } catch { fail("cannot launch \(args[2])") }
    guard let ms = wait(since: start, until: answers) else { fail("no answer within \(timeout) s") }
    print(String(format: "%.1f", ms))
case "away" where args.count == 2:
    // Prints the seconds since the last key or mouse event; fails when the screen is locked or
    // asleep: what is measured on screen is measured only while nobody uses the Mac.
    let idle = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!)
    let session = CGSessionCopyCurrentDictionary() as? [String: Any] ?? [:]
    print(Int(idle))
    if session["CGSSessionScreenIsLocked"] as? Bool == true || CGDisplayIsAsleep(CGMainDisplayID()) != 0 { exit(1) }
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
case "search" where args.count == 5:
    // The query typed in one burst, timed until the list under the search field stops changing: what
    // the person sees, captured from the screen, the same way for every app whatever draws it.
    guard let app = NSRunningApplication.runningApplications(withBundleIdentifier: args[2]).first else { fail("\(args[2]) is not running") }
    let pid = app.processIdentifier
    guard press(args[3]) else { fail("unknown hotkey \(args[3])") }
    guard wait(since: DispatchTime.now(), until: { windows(of: pid).contains(where: isLarge) }) != nil,
          let window = windows(of: pid).first(where: isLarge) else { fail("no window") }
    usleep(400_000)
    let list = { listImage(of: window) }
    guard let before = list() else { fail("the window cannot be captured (Screen Recording permission?)") }
    let start = DispatchTime.now()
    guard type(args[4]) else { fail("cannot type \(args[4])") }
    var last = before, settled: Double?
    var lastChange: Double?
    var captures = 0
    while Double(DispatchTime.now().uptimeNanoseconds - start.uptimeNanoseconds) / 1e9 < timeout {
        guard let now = list() else { break }
        captures += 1
        let elapsed = Double(DispatchTime.now().uptimeNanoseconds - start.uptimeNanoseconds) / 1e6
        if visiblyDifferent(now, last) {
            lastChange = elapsed
            last = now
            traceFrame(of: window, at: elapsed)
        }
        if let changed = lastChange, elapsed - changed > 400 { settled = changed; break }
    }
    usleep(150_000)
    _ = press("escape")
    usleep(150_000)
    _ = press("escape")
    // With CAPTURE_STATS, how often the screen was looked at: a capture slower than the app's frames
    // would make the time coarse.
    if ProcessInfo.processInfo.environment["CAPTURE_STATS"] != nil, let settled {
        FileHandle.standardError.write(Data(String(format: "captures %d, %.1f ms each\n", captures, (settled + 400) / Double(max(captures, 1))).utf8))
    }
    guard let ms = settled else { fail(lastChange == nil ? "the list never changed" : "the list never settled") }
    print(String(format: "%.1f", ms))
default:
    fail("usage: timing.swift startup <app path> [arg…] | away | palette <bundle id> <hotkey> | search <bundle id> <hotkey> <query> <expected>")
}
