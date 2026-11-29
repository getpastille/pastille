// SPDX-License-Identifier: MIT
// The global shortcut that opens the palette, through Carbon's hot keys: no permission needed.

import Carbon
import PastilleKit

final class HotKey {
    private var ref: EventHotKeyRef?
    private var handler: EventHandlerRef?
    private let action: () -> Void

    init(action: @escaping () -> Void) {
        self.action = action
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let me = Unmanaged.passUnretained(self).toOpaque()
        InstallEventHandler(GetApplicationEventTarget(), { _, _, data in
            guard let data else { return noErr }
            Unmanaged<HotKey>.fromOpaque(data).takeUnretainedValue().action()
            return noErr
        }, 1, &spec, me, &handler)
    }

    /// Registers "Cmd+Shift+V" and the like; the previous one is let go.
    func register(_ accel: String) {
        if let ref { UnregisterEventHotKey(ref) }
        ref = nil
        let parts = accel.split(separator: "+").map(String.init)
        guard let key = parts.last, let code = HotKey.keyCodes[key.uppercased()] else {
            Log.error("shortcut \(accel) not understood")
            return
        }
        var mods: UInt32 = 0
        for p in parts.dropLast() {
            switch p {
            case "Cmd": mods |= UInt32(cmdKey)
            case "Shift": mods |= UInt32(shiftKey)
            case "Alt": mods |= UInt32(optionKey)
            case "Ctrl": mods |= UInt32(controlKey)
            default: break
            }
        }
        let id = EventHotKeyID(signature: OSType(0x5041_5354), id: 1) // "PAST"
        let status = RegisterEventHotKey(UInt32(code), mods, id, GetApplicationEventTarget(), 0, &ref)
        if status != noErr { Log.error("shortcut \(accel) not registered (\(status))") }
    }

    private static let keyCodes: [String: Int] = ["P": kVK_ANSI_P, "V": kVK_ANSI_V]
}
