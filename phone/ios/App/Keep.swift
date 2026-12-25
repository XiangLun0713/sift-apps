import Foundation
import Security
import SiftCore

/// What the app remembers: the queue in a file, and the key to the Mac in the keychain. Neither goes into a backup.
enum Keep {
    private static let file = URL.applicationSupportDirectory.appending(path: "held.json")

    static func held() -> Held {
        guard let data = try? Data(contentsOf: file) else { return Held() }
        return (try? JSONDecoder().decode(Held.self, from: data)) ?? Held()
    }
    static func put(_ held: Held) throws {
        try FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
        // A refresh in the background has to read it while the phone is locked.
        try JSONEncoder().encode(held).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var here = file
        var how = URLResourceValues()
        how.isExcludedFromBackup = true
        try here.setResourceValues(how)
    }

    private static let item: [CFString: Any] = [
        kSecClass: kSecClassGenericPassword, kSecAttrService: "dev.sift.phone", kSecAttrAccount: "mac",
    ]
    static func paired() -> Paired? {
        var found: CFTypeRef?
        let ask = item.merging([kSecReturnData: true]) { $1 }
        guard SecItemCopyMatching(ask as CFDictionary, &found) == errSecSuccess, let data = found as? Data else {
            return nil
        }
        return try? JSONDecoder().decode(Paired.self, from: data)
    }
    /// False when the keychain refused, and then the phone is not paired.
    static func put(_ paired: Paired?) -> Bool {
        SecItemDelete(item as CFDictionary)
        guard let paired else { return true }
        guard let data = try? JSONEncoder().encode(paired) else { return false }
        let new = item.merging([
            kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]) { $1 }
        return SecItemAdd(new as CFDictionary, nil) == errSecSuccess
    }
}
