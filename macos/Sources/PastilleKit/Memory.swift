// SPDX-License-Identifier: MIT
// Giving memory back while the palette is closed, which is nearly all the time: the free pages
// of the allocator go back to the system instead of staying reserved for a later use.

import Darwin

public enum Memory {
    /// Returns the allocator's free pages to the system.
    public static func relieve() {
        malloc_zone_pressure_relief(nil, 0)
    }
}
