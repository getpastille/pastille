import Foundation
import NaturalLanguage
import Testing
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
        " The text is in French: write the title in French.")
    #expect(languageHint(for: "Hello, here is our proposal for the redesign of your website.") ==
        " The text is in English: write the title in English.")
    #expect(languageHint(for: "") == "")
}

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
