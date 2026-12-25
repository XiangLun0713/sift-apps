import Foundation
import Testing

@testable import SiftCore

private let print43 = String(repeating: "p", count: 43)

@Test func theCodeOnTheMacIsRead() throws {
    let code = try #require(Scanned("https://studio.local:47438/#12345678.\(print43)"))
    #expect(code.address.absoluteString == "https://studio.local:47438/")
    #expect(code.digits == "12345678" && code.print == print43)
    #expect(Scanned("https://studio.local:47438/#12345678")?.print == nil)
}

@Test(arguments: [
    "http://studio.local:47438/#12345678", "https://example.com:47438/#12345678",
    "https://studio.local.example.com/#12345678", "https://kim@studio.local/#12345678",
    "https://studio.local/other#12345678", "https://.local/#12345678", "https://studio.local/#1234",
    "https://studio.local/#12345678.short", "https://studio.local/", "sift://pr/acme/web/1", "",
])
func anyOtherCodeIsRefused(text: String) {
    #expect(Scanned(text) == nil)
}

@Test func theCodeCanBeTyped() throws {
    let code = try #require(Scanned(typed: " Studio.local ", code: "1234 5678"))
    #expect(code.address.absoluteString == "https://studio.local:47438/" && code.digits == "12345678")
    #expect(Scanned(typed: "example.com", code: "12345678") == nil)
}
