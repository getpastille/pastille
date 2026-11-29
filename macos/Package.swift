// swift-tools-version:5.9
// Pastille for macOS, native: AppKit for the palette and the menu bar, the shared JavaScript core
// (history, search, privacy, paste tidying) run by JavaScriptCore. No web view.
import PackageDescription

let package = Package(
    name: "Pastille",
    platforms: [.macOS(.v12)],
    targets: [
        .target(name: "PastilleKit"),
        .executableTarget(name: "Pastille", dependencies: ["PastilleKit"]),
        .testTarget(name: "PastilleKitTests", dependencies: ["PastilleKit"], exclude: ["Fixtures"]),
        .testTarget(name: "PastilleTests", dependencies: ["Pastille", "PastilleKit"]),
    ]
)
