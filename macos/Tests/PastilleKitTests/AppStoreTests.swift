import Foundation
import Testing
@testable import PastilleKit

@Test func aSandboxedCopyIsTheAppStoreOne() {
    #expect(Channel(environment: ["APP_SANDBOX_CONTAINER_ID": "io.github.perloudo.pastille"]) == .appStore)
    #expect(Channel(environment: [:]) == .github)
}

@Test func theAppStoreCopyOpensAtLoginOnlyOnceThePersonAsks() {
    // App Review 2.4.5 (iii): nothing starts at login without the person's consent.
    #expect(!Settings.restore("", lang: "en", channel: .appStore).openAtLogin)
    #expect(Settings.restore("", lang: "en", channel: .github).openAtLogin)
    #expect(Settings.restore(#"{"openAtLogin":true}"#, lang: "en", channel: .appStore).openAtLogin, "turned on, it stays on")
}

@Test func theAppStoreCopyManagesItsOwnBundledAgentWhateverItsName() {
    // A bundled agent is named after its app: Pastille Dev's never takes the released app's place.
    #expect(LoginAgent.manages(bundle: "io.github.perloudo.pastille-dev", channel: .appStore))
    #expect(!LoginAgent.manages(bundle: "io.github.perloudo.pastille-dev", channel: .github))
    #expect(!LoginAgent.manages(bundle: nil, channel: .appStore))
    #expect(LoginAgent.bundledPlistName(bundle: "io.github.perloudo.pastille") == "io.github.perloudo.pastille.plist")
}

@Test func theBundledAgentReopensPastilleHiddenAfterACrashOnly() throws {
    let template = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
        .appendingPathComponent("../../Resources/login-agent.plist").standardizedFileURL
    let text = try String(contentsOf: template, encoding: .utf8).replacingOccurrences(of: "$ID", with: "io.github.perloudo.pastille")
    let agent = try #require(try PropertyListSerialization.propertyList(from: Data(text.utf8), format: nil) as? [String: Any])
    #expect(agent["Label"] as? String == "io.github.perloudo.pastille")
    #expect(agent["BundleProgram"] as? String == "Contents/MacOS/Pastille")
    #expect(agent["ProgramArguments"] as? [String] == ["Pastille", "--hidden"])
    #expect((agent["KeepAlive"] as? [String: Bool])?["SuccessfulExit"] == false)
    #expect(agent["StandardErrorPath"] == nil, "the sandbox cannot write to ~/Library/Logs")
}

@Test func onlyTheGitHubCopyResetsItsAccessibilityEntry() {
    // tccutil is another program: the sandbox does not let it touch the privacy database.
    #expect(Accessibility.forgetsStaleEntry(on: .github))
    #expect(!Accessibility.forgetsStaleEntry(on: .appStore))
}
