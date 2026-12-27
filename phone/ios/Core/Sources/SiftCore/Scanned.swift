import Foundation

/// What the code on the Mac's screen says: `https://studio.local:47438/#12345678.<print of the certificate>`.
public struct Scanned: Equatable, Sendable {
    public var address: URL
    public var digits: String
    /// Nil when the Mac's name left no room for it, or when you typed the code. Then the phone itself must trust the
    /// certificate, as it does for the page.
    public var print: String?

    /// Only a name on your own network, so that no code can point the app at another server.
    public init?(_ text: String) {
        guard let parts = URLComponents(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
            let address = Self.home(parts)
        else { return nil }
        let said = (parts.fragment ?? "").split(separator: ".", omittingEmptySubsequences: false)
        guard said.count <= 2, let first = said.first, let digits = Self.digits(String(first)) else { return nil }
        if said.count == 2 {
            guard said[1].count == 43, said[1].allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || "-_".contains($0)) })
            else { return nil }
            print = String(said[1])
        }
        (self.address, self.digits) = (address, digits)
    }

    public init?(typed address: String, code: String) {
        let text = address.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let parts = URLComponents(string: text.contains("://") ? text : "https://\(text)"),
            let home = Self.home(parts), let digits = Self.digits(code)
        else { return nil }
        (self.address, self.digits, print) = (home, digits, nil)
    }

    private static func digits(_ text: String) -> String? {
        let all = text.filter { !$0.isWhitespace }
        return all.count == 8 && all.allSatisfy { $0.isASCII && $0.isNumber } ? all : nil
    }

    private static func home(_ parts: URLComponents) -> URL? {
        guard parts.scheme?.lowercased() == "https", parts.user == nil, parts.password == nil, parts.query == nil,
            parts.path.isEmpty || parts.path == "/",
            let host = parts.host?.lowercased(), host.hasSuffix(".local"), host.count > 6
        else { return nil }
        return URL(string: "https://\(host):\(parts.port ?? 47438)/")
    }
}
