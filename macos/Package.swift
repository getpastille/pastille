// swift-tools-version:5.9
// Pastille for macOS, native: AppKit for the palette and the menu bar, the shared JavaScript core
// (history, search, privacy, paste tidying) run by JavaScriptCore. No web view.
import PackageDescription

let package = Package(
    name: "Pastille",
    platforms: [.macOS(.v12)],
    dependencies: [
        // Updates, checked against an EdDSA key: no Apple Developer certificate needed.
        .package(url: "https://github.com/sparkle-project/Sparkle", from: "2.10.1"),
    ],
    targets: [
        .target(name: "PastilleKit"),
        .executableTarget(name: "Pastille", dependencies: ["PastilleKit", .product(name: "Sparkle", package: "Sparkle")]),
        .testTarget(name: "PastilleKitTests", dependencies: ["PastilleKit"], exclude: ["Fixtures"]),
        .testTarget(name: "PastilleTests", dependencies: ["Pastille", "PastilleKit"]),
    ]
)
