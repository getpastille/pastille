// SPDX-License-Identifier: MIT
// The text of images, read on this Mac by Apple Vision: nothing to install, nothing sent away.

import Foundation
import Vision

public enum OCR {
    /// The languages Vision reads, most likely first.
    static let languages = ["fr-FR", "en-US"]

    /// The image files read: what a capture tool or the Finder copies.
    static let imageExtensions: Set<String> = ["png", "jpg", "jpeg", "heic", "heif", "tif", "tiff", "gif", "webp", "bmp"]
    /// Larger files are not read: a capture is a few MB.
    static let maxFileBytes = 50 * 1024 * 1024

    /// The text of an image file copied (a capture, a Finder copy); empty for any other file,
    /// a file gone or too large, or a path that is not absolute.
    public static func text(file path: String) -> String {
        let url = URL(fileURLWithPath: path)
        guard path.hasPrefix("/"), imageExtensions.contains(url.pathExtension.lowercased()),
              let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey]),
              values.isRegularFile == true, (values.fileSize ?? 0) <= maxFileBytes,
              let data = try? Data(contentsOf: url) else { return "" }
        return text(png: data)
    }

    /// One line per line of text, in reading order; empty when there is none or the image is unreadable.
    public static func text(png: Data) -> String {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        request.recognitionLanguages = languages
        do {
            try VNImageRequestHandler(data: png, options: [:]).perform([request])
        } catch {
            return ""
        }
        return (request.results ?? [])
            .compactMap { $0.topCandidates(1).first?.string.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
            .joined(separator: "\n")
    }
}
