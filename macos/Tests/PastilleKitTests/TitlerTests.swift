import Foundation
import NaturalLanguage
import Testing
#if canImport(FoundationModels)
import FoundationModels
#endif
@testable import PastilleKit

/// The real on-device model, on a Mac that has Apple Intelligence; skipped everywhere else.
@MainActor @Test(.enabled(if: Titler.available, "needs Apple Intelligence"))
func theOnDeviceModelNamesALongCopy() async throws {
    let text = """
        Bonjour Louis,
        Suite à notre échange de ce matin, voici notre proposition pour la refonte de votre site : \
        nouvelle maquette, migration du contenu et hébergement pendant un an, pour 4 800 € HT. \
        Nous pouvons commencer dès le 5 janvier si vous validez avant la fin de la semaine.
        Bien à vous, Claire
        """
    let title: String? = await withCheckedContinuation { done in Titler.title(for: text) { done.resume(returning: $0) } }
    // The palette keeps the first line (cleanModelTitle): the model sometimes adds a summary below.
    let first = (title ?? "").split(separator: "\n").first.map(String.init) ?? ""
    print("Apple Intelligence title: \(first)")
    let words = first.split(whereSeparator: \.isWhitespace)
    #expect(!words.isEmpty && words.count <= 12)
    #expect(NLLanguageRecognizer.dominantLanguage(for: first) == .french)
}

@Test func theModelIsToldTheLanguageOfTheText() {
    #expect(languageHint(for: "Bonjour, voici notre proposition pour la refonte de votre site.") ==
        "The text is in French: write the title in French.")
    #expect(languageHint(for: "Hello, here is our proposal for the redesign of your website.") ==
        "The text is in English: write the title in English.")
    #expect(languageHint(for: "") == "")
}

/// The language goes in the prompt, so the instructions stay the same for every copy; only the
/// start of a long copy is sent.
@Test func thePromptCarriesTheLanguageAndTheStartOfTheCopy() {
    let text = "Bonjour, voici notre proposition pour la refonte de votre site."
    #expect(titlePrompt(for: text) == "The text is in French: write the title in French.\n\n\(text)")
    #expect(titlePrompt(for: "") == "")
    #expect(titlePrompt(for: String(repeating: "a", count: 5000)).count <= titleInputLimit + 60)
}

#if canImport(FoundationModels)
/// A failure the model may get past later answers nil (the copy is asked again); one it never
/// will answers an empty title (the copy is marked asked).
@available(macOS 26.0, *)
@Test func passingFailuresAreAskedAgainLastingOnesAreNot() {
    typealias E = LanguageModelSession.GenerationError
    let c = E.Context(debugDescription: "test")
    for error: any Error in [E.rateLimited(c), E.concurrentRequests(c), E.assetsUnavailable(c), CancellationError(), TitleTimeout()] {
        #expect(ModelTitler.answer(after: error) == nil, "\(error)")
    }
    for error: any Error in [E.guardrailViolation(c), E.unsupportedLanguageOrLocale(c), E.exceededContextWindowSize(c),
                             E.refusal(.init(transcriptEntries: []), c), E.decodingFailure(c)] {
        #expect(ModelTitler.answer(after: error) == "", "\(error)")
    }
}
#endif

/// Asking on a Mac without the model answers nil at once, and nothing breaks.
@MainActor @Test(.enabled(if: !Titler.available, "this Mac has Apple Intelligence"))
func withoutTheModelATitleIsNil() async {
    let title: String? = await withCheckedContinuation { done in Titler.title(for: "x") { done.resume(returning: $0) } }
    #expect(title == nil)
}

/// A copy far longer than the model's context (4,096 tokens) still gets a title: only its start is read.
@MainActor @Test(.enabled(if: Titler.available, "needs Apple Intelligence"))
func aCopyLongerThanTheModelsContextStillGetsATitle() async throws {
    let code = String(repeating: "export function paste(item, {original = false, target} = {}) { return tidy(item, target); }\n", count: 300)
    let title: String? = await withCheckedContinuation { done in Titler.title(for: code) { done.resume(returning: $0) } }
    #expect(title?.isEmpty == false)
}
