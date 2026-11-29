// SPDX-License-Identifier: MIT
// The text of images, read on this Mac by Apple Vision: nothing to install, nothing sent away.

import Foundation
import Vision

public enum OCR {
    /// The languages Vision reads, most likely first.
    static let languages = ["fr-FR", "en-US"]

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
