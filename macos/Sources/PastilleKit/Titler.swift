// SPDX-License-Identifier: MIT
// A few words that name a long copy, written by the on-device model of Apple Intelligence, for the
// copies no rule of the palette names. On a Mac without it (an older macOS, an Intel Mac,
// Apple Intelligence off, a build made with an older SDK), `available` is false and nothing is asked.

import Foundation
import NaturalLanguage
#if canImport(FoundationModels)
import FoundationModels
#endif

public enum Titler {
    /// Whether the on-device model can name copies on this Mac, right now.
    public static var available: Bool {
        #if canImport(FoundationModels)
        if #available(macOS 26.0, *) {
            if case .available = SystemLanguageModel.default.availability { return true }
        }
        #endif
        return false
    }

    /// Names a copy; `done` gets the model's words on the main queue, or nil when there are none.
    /// The palette's code cleans the words and keeps them only if they look like a title.
    public static func title(for text: String, done: @escaping (String?) -> Void) {
        #if canImport(FoundationModels)
        if #available(macOS 26.0, *), available {
            Task {
                let title = await ModelTitler.title(for: text)
                DispatchQueue.main.async { done(title) }
            }
            return
        }
        #endif
        done(nil)
    }
}

#if canImport(FoundationModels)
@available(macOS 26.0, *)
enum ModelTitler {
    /// Plain text, not a generated type: the palette's code (cleanModelTitle) makes the answer fit
    /// for a row, and the macros of guided generation ship with Xcode only, not with the command-line tools.
    static let instructions = """
        You name pieces of text that someone copied, so they can recognise each one in a list. \
        Answer with a title of three to six words, in the same language as the text, and nothing else: \
        no quotes, no final period, no explanation. Name what the text is about \
        (a quote for a website, a meeting moved to Thursday), not its first words.
        """

    /// The start of a copy, whatever the palette sends: the model's context holds 4,096 tokens.
    static let maxInput = 1200

    /// One session per copy: a session answers one request at a time, and copies arrive together.
    static func title(for text: String) async -> String? {
        do {
            let start = String(text.prefix(maxInput))
            let session = LanguageModelSession(instructions: instructions + languageHint(for: start))
            let response = try await session.respond(to: start, options: GenerationOptions(temperature: 0.2))
            return response.content
        } catch {
            Log.error("title not written: \(error)")
            return nil
        }
    }
}
#endif

/// The language of the text, said to the model: left to itself, it answers in English. Found by
/// rules (NaturalLanguage's recogniser), not by the model; empty when the language is unclear.
func languageHint(for text: String) -> String {
    guard let code = NLLanguageRecognizer.dominantLanguage(for: text)?.rawValue, code != "und",
          let name = Locale(identifier: "en").localizedString(forLanguageCode: code) else { return "" }
    return " The text is in \(name): write the title in \(name)."
}
