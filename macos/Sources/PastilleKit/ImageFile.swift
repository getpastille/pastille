// SPDX-License-Identifier: MIT
// An image copied as a file (a CleanShot capture, a Finder copy), read where it lies: for its text
// and for its look. Only image files, of a reasonable size, at an absolute path.

import Foundation

public enum ImageFile {
    /// The extensions read as images.
    static let extensions: Set<String> = ["png", "jpg", "jpeg", "heic", "heif", "tif", "tiff", "gif", "webp", "bmp"]
    /// Larger files are not read: a capture is a few MB.
    static let maxBytes = 50 * 1024 * 1024

    /// The bytes of the image file at `path`; nil for any other file, a file gone or too large,
    /// or a path that is not absolute.
    public static func read(_ path: String) -> Data? {
        let url = URL(fileURLWithPath: path)
        guard path.hasPrefix("/"), extensions.contains(url.pathExtension.lowercased()),
              let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey]),
              values.isRegularFile == true, (values.fileSize ?? 0) <= maxBytes else { return nil }
        return try? Data(contentsOf: url)
    }
}
