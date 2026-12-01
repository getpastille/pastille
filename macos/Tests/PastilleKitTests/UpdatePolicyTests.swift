import Testing
@testable import PastilleKit

private let feed = "https://github.com/getpastille/pastille/releases/latest/download/appcast.xml"
private let key = "pTn3Lm2B0x0vZ7Qy0aV4lQ1mZr0c1r0wZ1b9u1k2f3g="

@Test func aReleasedAppLooksForUpdates() {
    #expect(UpdatePolicy.enabled(info: ["SUFeedURL": feed, "SUPublicEDKey": key], bundle: ownBundle))
}

@Test func theDevAppNeverUpdates() {
    #expect(!UpdatePolicy.enabled(info: ["SUFeedURL": feed, "SUPublicEDKey": key], bundle: ownBundle + "-dev"))
}

@Test func withoutAFeedOrAKeyThereIsNoUpdater() {
    // swift run, or a build that lost its keys: Sparkle would refuse every update anyway.
    #expect(!UpdatePolicy.enabled(info: [:], bundle: ownBundle))
    #expect(!UpdatePolicy.enabled(info: ["SUFeedURL": feed], bundle: ownBundle))
    #expect(!UpdatePolicy.enabled(info: ["SUPublicEDKey": key], bundle: ownBundle))
    #expect(!UpdatePolicy.enabled(info: ["SUFeedURL": "", "SUPublicEDKey": key], bundle: ownBundle))
}

@Test func onlyAnHttpsFeedIsTrusted() {
    #expect(!UpdatePolicy.enabled(info: ["SUFeedURL": "http://example.com/appcast.xml", "SUPublicEDKey": key], bundle: ownBundle))
}
