import Foundation
import Testing
@testable import PastilleKit

/// How fast the on-device model names copies: run by hand on a Mac with Apple Intelligence,
/// `PASTILLE_BENCH=1 swift test --filter titlerBench`. Prints the first call (the model may be cold),
/// then the median and the slowest of the rest, how many of the texts got a title, and the memory
/// footprint of the process before and after.
@MainActor @Test(.enabled(if: Titler.available && ProcessInfo.processInfo.environment["PASTILLE_BENCH"] == "1"))
func titlerBench() async {
    let before = footprintMB()
    var times: [Double] = []
    var named = 0
    for text in benchTexts {
        let start = Date()
        let title: String? = await withCheckedContinuation { done in Titler.title(for: text) { done.resume(returning: $0) } }
        times.append(Date().timeIntervalSince(start) * 1000)
        if let title, !title.isEmpty { named += 1 }
        print("bench: \(Int(times.last!)) ms  \(title ?? "nil")")
    }
    let warm = times.dropFirst().sorted()
    let median = warm[warm.count / 2], slowest = warm.last ?? 0
    print("bench: footprint \(before) MB before, \(footprintMB()) MB after")
    print("bench: first \(Int(times[0])) ms, median \(Int(median)) ms, slowest \(Int(slowest)) ms, named \(named)/\(benchTexts.count)")
    #expect(named == benchTexts.count)
}

/// The process's memory footprint, as Activity Monitor counts it.
private func footprintMB() -> Int {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
    let result = withUnsafeMutablePointer(to: &info) {
        $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) }
    }
    return result == KERN_SUCCESS ? Int(info.phys_footprint / 1_048_576) : -1
}

private let filler = " Merci de me dire si cela vous convient, je reste disponible pour en parler."

/// Ten long copies of the kinds people keep: mails, messages, notes, code, in French and English.
let benchTexts: [String] = [
    "Bonjour Claire,\nSuite à notre échange, voici la proposition pour la refonte du site : nouvelle maquette, migration du contenu et hébergement pendant un an, pour 4 800 € HT." + filler,
    "Salut ! Finalement la réunion de jeudi est déplacée à vendredi 10 h, même salle. Tu peux prévenir l'équipe produit ? Et pense à ramener les maquettes imprimées." + filler,
    "Hi team,\nThe release is blocked by the flaky payment test on CI. I've opened a ticket and pinned the Stripe SDK to the previous version until we find the cause.\nThanks for your patience, and sorry for the noise in the channel today.",
    "Recette de la pâte à crêpes : 250 g de farine, 4 œufs, un demi-litre de lait, une pincée de sel et 50 g de beurre fondu. Laisser reposer une heure avant de cuire." + filler,
    "func retry<T>(times: Int, _ body: () async throws -> T) async throws -> T {\n    var last: Error?\n    for _ in 0..<times {\n        do { return try await body() } catch { last = error }\n    }\n    throw last!\n}",
    "Coucou, tu as vu le message de la propriétaire ? Elle passe samedi matin pour l'état des lieux, il faudrait que l'appartement soit rangé et que la caution soit prête." + filler,
    "Meeting notes, product sync:\n- onboarding drop-off is at the permissions screen\n- we test a shorter copy next week\n- design to send two variants by Tuesday\n- analytics dashboard still missing the funnel view",
    "Rappel : votre rendez-vous chez le dentiste est confirmé le 12 décembre à 14 h 30. En cas d'empêchement, merci de prévenir au moins 48 heures à l'avance." + filler,
    "Dear customer, your order has shipped and should arrive within three to five business days. You can follow the parcel from your account page, under Orders, at any time.",
    "Idées pour le week-end : marché le samedi matin, balade en forêt l'après-midi si la pluie s'arrête, et dîner chez Paul le dimanche soir. Il faut acheter un cadeau pour sa fille." + filler,
]
