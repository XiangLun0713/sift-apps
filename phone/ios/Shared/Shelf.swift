import Foundation
import SiftCore

/// Where the app leaves what the widget shows. Only counts, titles and names, never code.
enum Shelf {
    private static var file: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.dev.sift.phone")?
            .appending(path: "glance.json")
    }
    static func read() -> Glance? {
        guard let file, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(Glance.self, from: data)
    }
    static func put(_ glance: Glance?) {
        guard let file else { return }
        guard let glance, let data = try? JSONEncoder().encode(glance) else {
            try? FileManager.default.removeItem(at: file)
            return
        }
        try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}
