// SPDX-License-Identifier: MIT
// A few words that name a long copy, written by the on-device model of Apple Intelligence, for the
// copies no rule of the palette names. On a Mac without it (an older macOS, an Intel Mac,
// Apple Intelligence off, a build made with an older SDK), `available` is false and nothing is asked.

import Foundation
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
@Generable(description: "A short title that names a piece of copied text")
struct CopyTitle {
    @Guide(description: "Three to six words, in the language of the text, naming what the text is about. No quotes, no final period.")
    var title: String
}

@available(macOS 26.0, *)
enum ModelTitler {
    static let instructions = """
        You name pieces of text that someone copied, so they can recognise each one in a list. \
        Read the text and give it a title of three to six words, in the same language as the text. \
        Name what it is about (a quote for a website, a meeting moved to Thursday), not its first words.
        """

    /// One session per copy: a session answers one request at a time, and copies arrive together.
    static func title(for text: String) async -> String? {
        do {
            let session = LanguageModelSession(instructions: instructions)
            let response = try await session.respond(to: text, generating: CopyTitle.self)
            return response.content.title
        } catch {
            Log.error("title not written: \(error)")
            return nil
        }
    }
}
#endif
