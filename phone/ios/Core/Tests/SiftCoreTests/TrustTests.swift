#if canImport(Security)
import Foundation
import Security
import Testing

@testable import SiftCore

/// Two certificates as Sift on a Mac makes them. `mac.pem` is what the server sends, `other.pem` is of another Mac.
private func certificates(_ name: String) throws -> [SecCertificate] {
    let file = try #require(Bundle.module.url(forResource: "Made/\(name)", withExtension: "pem"))
    return try String(contentsOf: file, encoding: .utf8)
        .components(separatedBy: "-----BEGIN CERTIFICATE-----").dropFirst()
        .map { part in
            let body = part.components(separatedBy: "-----END")[0].filter { !$0.isWhitespace }
            let data = try #require(Data(base64Encoded: body))
            return try #require(SecCertificateCreateWithData(nil, data as CFData))
        }
}
private func trust(_ chain: [SecCertificate], for host: String) throws -> SecTrust {
    var made: SecTrust?
    SecTrustCreateWithCertificates(chain as CFArray, SecPolicyCreateSSL(true, host as CFString), &made)
    let trust = try #require(made)
    // They last 800 days, and this test should not end with them.
    SecTrustSetVerifyDate(trust, Date(timeIntervalSince1970: 1_800_000_000) as CFDate)
    return trust
}
private func print(_ c: SecCertificate) -> String { digest(SecCertificateCopyData(c) as Data) }

@Test func onlyTheMacWhoseCodeYouScannedIsTrusted() throws {
    let chain = try certificates("mac")
    let other = try certificates("other")[0]
    #expect(isTrusted(try trust(chain, for: "studio.local"), print: print(chain[1])))
    #expect(!isTrusted(try trust(chain, for: "other.local"), print: print(chain[1])))
    #expect(!isTrusted(try trust(chain, for: "studio.local"), print: print(other)))
    #expect(!isTrusted(try trust([chain[0]], for: "studio.local"), print: print(chain[1])))
    // Someone who sends the right certificate along with a server of their own.
    #expect(!isTrusted(try trust([other, chain[1]], for: "studio.local"), print: print(chain[1])))
}
#endif
