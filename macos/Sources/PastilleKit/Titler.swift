// SPDX-License-Identifier: MIT
// A few words that name a long copy, written by the on-device model of Apple Intelligence, for the
// copies no rule of the palette names. On a Mac without it (an older macOS, an Intel Mac,
// Apple Intelligence off, a build made with an older SDK), `available` is false and nothing is asked.

import Foundation
import NaturalLanguage
import os
#if canImport(FoundationModels)
import FoundationModels
#endif

public enum Titler {
    /// Whether the on-device model can name copies on this Mac, right now.
    public static var available: Bool {
        #if canImport(FoundationModels)
        if #available(macOS 26.0, *) {
            if case .available = ModelTitler.model.availability { return true }
        }
        #endif
        return false
    }

    /// Names a copy; `done` gets, on the main queue, the model's words, an empty string when it will
    /// never name this copy, or nil when it cannot answer now (the palette asks again later).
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

/// A title that took too long: counted as a passing failure, the copy is asked again later.
struct TitleTimeout: Error {}

#if canImport(FoundationModels)
@available(macOS 26.0, *)
enum ModelTitler {
    /// The guardrails made to transform the person's own text. The default ones took about 6.5 s
    /// more per title on this Mac (7.3 s median against 0.4 s), and refused harmless messages.
    static let model = SystemLanguageModel(guardrails: .permissiveContentTransformations)

    /// The same for every copy, the language included in the prompt instead: the model reads them
    /// the same way each time. Plain text, not a generated type: the palette's code (cleanModelTitle)
    /// makes the answer fit for a row, and the macros of guided generation ship with Xcode only.
    static let instructions = """
        You name pieces of text that someone copied, so they can recognise each one in a list. \
        Answer with a title of three to six words, in the language of the text, and nothing else: \
        no quotes, no final period, no explanation. Name what the text is about \
        (a quote for a website, a meeting moved to Thursday), not its first words.
        """

    /// Six words fit in about a dozen tokens: the cap stops the model when it starts explaining.
    static let options = GenerationOptions(sampling: .greedy, maximumResponseTokens: 24)

    /// Far above a cold start (about 10 s measured, more with a few copies queued): only a call
    /// that hangs is cut, and its copy is asked again later.
    static let timeout = Duration.seconds(30)

    private static let log = Logger(subsystem: "io.github.perloudo.pastille", category: "titles")

    /// One session per copy: a session answers one request at a time and keeps what it read,
    /// so reusing one would fill the model's context (4,096 tokens) within a few copies.
    static func title(for text: String) async -> String? {
        let start = ContinuousClock.now
        do {
            let session = LanguageModelSession(model: model, instructions: instructions)
            let title = try await respond(session, to: titlePrompt(for: text))
            log.info("title in \(ms(since: start)) ms")
            return title
        } catch {
            let answer = answer(after: error)
            log.error("no title after \(ms(since: start)) ms, \(answer == nil ? "ask again" : "never", privacy: .public): \(String(describing: error), privacy: .public)")
            return answer
        }
    }

    /// What a failure answers: nil when the model may get past it later (busy, not ready, too slow),
    /// an empty title when it never will for this copy (refused, unsupported language, too long).
    static func answer(after error: any Error) -> String? {
        guard let error = error as? LanguageModelSession.GenerationError else { return nil }
        switch error {
        case .rateLimited, .concurrentRequests, .assetsUnavailable: return nil
        default: return ""
        }
    }

    private static func respond(_ session: LanguageModelSession, to prompt: String) async throws -> String {
        try await withThrowingTaskGroup(of: String.self) { group in
            group.addTask { try await session.respond(to: prompt, options: options).content }
            group.addTask {
                try await Task.sleep(for: timeout)
                throw TitleTimeout()
            }
            defer { group.cancelAll() }
            guard let first = try await group.next() else { throw TitleTimeout() }
            return first
        }
    }

    private static func ms(since start: ContinuousClock.Instant) -> Int {
        let elapsed = ContinuousClock.now - start
        return Int(elapsed.components.seconds * 1000 + elapsed.components.attoseconds / 1_000_000_000_000_000)
    }
}
#endif

/// The start of a copy, whatever the palette sends: the model's context holds 4,096 tokens.
let titleInputLimit = 1200

/// What the model reads: the language of the copy, then its start.
func titlePrompt(for text: String) -> String {
    let start = String(text.prefix(titleInputLimit))
    let hint = languageHint(for: start)
    return hint.isEmpty ? start : "\(hint)\n\n\(start)"
}

/// The language of the text, said to the model: left to itself, it answers in English. Found by
/// rules (NaturalLanguage's recogniser), not by the model; empty when the language is unclear.
func languageHint(for text: String) -> String {
    guard let code = NLLanguageRecognizer.dominantLanguage(for: text)?.rawValue, code != "und",
          let name = Locale(identifier: "en").localizedString(forLanguageCode: code) else { return "" }
    return "The text is in \(name): write the title in \(name)."
}
