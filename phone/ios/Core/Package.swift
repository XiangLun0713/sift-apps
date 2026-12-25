// swift-tools-version: 6.0
import PackageDescription

/// What the app, the widget and the watch share, without any screen. It is tested on Linux too.
let package = Package(
    name: "SiftCore",
    platforms: [.iOS(.v18), .watchOS(.v11), .macOS(.v15)],
    products: [.library(name: "SiftCore", targets: ["SiftCore"])],
    targets: [
        .target(name: "SiftCore"),
        .testTarget(name: "SiftCoreTests", dependencies: ["SiftCore"], resources: [.copy("Made")]),
    ]
)
