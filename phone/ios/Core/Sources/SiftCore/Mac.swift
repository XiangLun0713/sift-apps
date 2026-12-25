// The parts that need Apple's own security library. The rest of the package is also tested without it.
#if canImport(Security)
import CryptoKit
import Foundation
import Security

/// The Mac this phone is paired with. The key is in the keychain and never leaves the phone but to the Mac.
public struct Paired: Codable, Equatable, Sendable {
    public var address: URL
    public var key: String
    public var print: String?
    public init(address: URL, key: String, print: String?) {
        (self.address, self.key, self.print) = (address, key, print)
    }
}

/// Whether this is the Mac whose code you scanned: its certificate was signed by the one with this print, for this name.
public func isTrusted(_ trust: SecTrust, print: String) -> Bool {
    guard let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
        let own = chain.first(where: { digest(SecCertificateCopyData($0) as Data) == print })
    else { return false }
    guard SecTrustSetAnchorCertificates(trust, [own] as CFArray) == errSecSuccess,
        SecTrustSetAnchorCertificatesOnly(trust, true) == errSecSuccess
    else { return false }
    return SecTrustEvaluateWithError(trust, nil)
}

/// As the Mac writes it.
func digest(_ data: Data) -> String {
    Data(SHA256.hash(data: data)).base64EncodedString()
        .replacingOccurrences(of: "+", with: "-")
        .replacingOccurrences(of: "/", with: "_")
        .replacingOccurrences(of: "=", with: "")
}

public enum Trouble: Error, Equatable {
    /// The Mac no longer knows this phone.
    case unpaired
    /// The Mac answered, and said no. `left` is how many tries a code has.
    case refused(Int, left: Int?)
    /// Asleep, or on another network.
    case away
}

/// Talks to the Mac and to nothing else.
public struct Mac: Sendable {
    let address: URL
    let key: String
    private let session: URLSession

    public init(address: URL, key: String = "", print: String?) {
        (self.address, self.key) = (address, key)
        let how = URLSessionConfiguration.ephemeral
        // Long enough for a slow wifi, short enough to notice that the Mac sleeps.
        how.timeoutIntervalForRequest = 8
        how.timeoutIntervalForResource = 25
        how.waitsForConnectivity = false
        session = URLSession(configuration: how, delegate: Guard(host: address.host() ?? "", print: print), delegateQueue: nil)
    }
    public init(_ to: Paired) { self.init(address: to.address, key: to.key, print: to.print) }

    private func ask(_ path: String, _ body: (any Encodable)? = nil) async throws -> Data {
        defer { session.finishTasksAndInvalidate() }
        var request = URLRequest(url: address.appending(path: path))
        request.setValue("Bearer \(key)", forHTTPHeaderField: "authorization")
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "content-type")
            request.httpBody = try JSONEncoder().encode(body)
        }
        guard let (data, reply) = try? await session.data(for: request) else { throw Trouble.away }
        let status = (reply as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { throw Trouble.unpaired }
        struct Said: Decodable { var left: Int? }
        guard status == 200 else {
            throw Trouble.refused(status, left: (try? JSONDecoder().decode(Said.self, from: data))?.left)
        }
        return data
    }

    public static func pair(_ code: Scanned, name: String) async throws -> Paired {
        struct Key: Decodable { var key: String }
        let mac = Mac(address: code.address, print: code.print)
        let said = try await mac.ask("pair", ["code": code.digits, "name": name])
        let key = try JSONDecoder().decode(Key.self, from: said).key
        return Paired(address: code.address, key: key, print: code.print)
    }
    public func bag() async throws -> Bag { try JSONDecoder().decode(Bag.self, from: await ask("bag")) }
    public func handIn(_ answers: [Answer]) async throws { _ = try await ask("answers", ["answers": answers]) }
    public func say(_ yes: Yes) async throws { _ = try await ask("yes", yes) }
}

private final class Guard: NSObject, URLSessionDelegate, URLSessionTaskDelegate {
    let host: String
    let print: String?
    init(host: String, print: String?) { (self.host, self.print) = (host, print) }

    func urlSession(
        _: URLSession, didReceive challenge: URLAuthenticationChallenge
    ) async -> (URLSession.AuthChallengeDisposition, URLCredential?) {
        let space = challenge.protectionSpace
        guard space.authenticationMethod == NSURLAuthenticationMethodServerTrust, let print else {
            return (.performDefaultHandling, nil)
        }
        guard space.host.lowercased() == host, let trust = space.serverTrust, isTrusted(trust, print: print) else {
            return (.cancelAuthenticationChallenge, nil)
        }
        return (.useCredential, URLCredential(trust: trust))
    }

    /// The Mac never sends the app elsewhere, so whoever does is not the Mac.
    func urlSession(
        _: URLSession, task _: URLSessionTask, willPerformHTTPRedirection _: HTTPURLResponse, newRequest _: URLRequest
    ) async -> URLRequest? { nil }
}
#endif
