// SPDX-License-Identifier: MIT
// The paste key, taken from every app while copies wait to be pasted one by one, as the GNOME Shell
// extension does with a grab (linux/lib/pastekey.js): an event tap keeps the person's ⌘V from the
// app and tells the palette, which presses ⌘V itself once the next copy is on the pasteboard. The
// ⌘V Pastille presses carries a mark, so the tap lets it through. Needs the Accessibility
// permission, which pasting asks for already.

import AppKit
import CoreGraphics

public final class PasteKeyTap {
    /// Set on the events of the ⌘V Pastille presses itself ("PAST").
    public static let ownMark: Int64 = 0x5041_5354
    private static let vKey: Int64 = 9

    private let onPress: () -> Void
    private let letThrough: () -> Bool
    private var tap: CFMachPort?
    private var source: CFRunLoopSource?

    /// - Parameters:
    ///   - onPress: the person pressed ⌘V in an app; called on the main thread.
    ///   - letThrough: true while ⌘V belongs to Pastille's own window (the palette's search field).
    public init(onPress: @escaping () -> Void, letThrough: @escaping () -> Bool = { false }) {
        self.onPress = onPress
        self.letThrough = letThrough
    }

    deinit { disarm() }

    /// Whether a key down is the person's ⌘V: ⌘ alone with V, not Pastille's own.
    public static func isPasteKey(keyCode: Int64, flags: CGEventFlags, mark: Int64) -> Bool {
        guard keyCode == vKey, mark != ownMark else { return false }
        return flags.intersection([.maskCommand, .maskShift, .maskAlternate, .maskControl]) == .maskCommand
    }

    public var armed: Bool { tap != nil }

    public func arm() {
        guard tap == nil else { return }
        let mask = CGEventMask(1 << CGEventType.keyDown.rawValue)
        let me = Unmanaged.passUnretained(self).toOpaque()
        guard let tap = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap, options: .defaultTap,
                                          eventsOfInterest: mask, callback: { _, type, event, info in
            guard let info else { return Unmanaged.passUnretained(event) }
            return Unmanaged<PasteKeyTap>.fromOpaque(info).takeUnretainedValue().handle(type, event)
        }, userInfo: me) else {
            Log.error("the paste key could not be taken: no event tap (Accessibility?)")
            return
        }
        let source = CFMachPortCreateRunLoopSource(nil, tap, 0)
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: tap, enable: true)
        self.tap = tap
        self.source = source
    }

    public func disarm() {
        guard let tap else { return }
        CGEvent.tapEnable(tap: tap, enable: false)
        if let source { CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes) }
        CFMachPortInvalidate(tap)
        self.tap = nil
        source = nil
    }

    private func handle(_ type: CGEventType, _ event: CGEvent) -> Unmanaged<CGEvent>? {
        // macOS turns a slow tap off; it is turned back on, and that event goes on its way.
        if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
            if let tap { CGEvent.tapEnable(tap: tap, enable: true) }
            return Unmanaged.passUnretained(event)
        }
        guard type == .keyDown,
              PasteKeyTap.isPasteKey(keyCode: event.getIntegerValueField(.keyboardEventKeycode), flags: event.flags,
                                     mark: event.getIntegerValueField(.eventSourceUserData)),
              !letThrough() else { return Unmanaged.passUnretained(event) }
        // A held ⌘V repeats: the repeats are kept from the app, and paste nothing more.
        if event.getIntegerValueField(.keyboardEventAutorepeat) == 0 {
            DispatchQueue.main.async { [onPress] in onPress() }
        }
        return nil
    }
}

/// How far the copies pasted one by one are, as the palette sends it; nil once none wait.
public struct QueueProgress: Equatable {
    public let done: Int
    public let total: Int

    public init(done: Int, total: Int) {
        (self.done, self.total) = (done, total)
    }

    public init?(json: Any?) {
        guard let raw = json as? [String: Any], let done = raw["done"] as? Int, let total = raw["total"] as? Int,
              done > 0, done < total else { return nil }
        self.init(done: done, total: total)
    }

    /// "2/4", beside the menu bar icon.
    public var label: String { "\(done)/\(total)" }
}
