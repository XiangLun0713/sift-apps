import Foundation

/// The queue as the Mac packed it. `src/phone/bag.ts` says what is in it, and a test keeps the two the same.
public struct Bag: Codable, Equatable, Sendable {
    /// In seconds.
    public var at: Double
    public var prs: [PackedPr]
    /// The PRs to review that have no questions.
    public var more: Int
    public var read: [ReadPr]
}

public struct PackedPr: Codable, Equatable, Sendable {
    public var key: String
    public var commit: String
    public var title: String
    public var author: String
    public var risk: String?
    public var minutes: Int
    public var summary: String
    public var questions: [Question]
}

public struct Question: Codable, Equatable, Sendable {
    public var name: String
    public var path: String
    public var line: Int
    public var question: String
    public var why: String
    /// What asking would put in your review. Without it you write the words.
    public var comment: String
    public var unsure: String?
    public var code: [CodeLine]
}

public struct CodeLine: Codable, Equatable, Sendable {
    public var type: String
    public var n: Int
    public var text: String
}

/// A PR of which you answered every question. With `stays` it has to be approved on the Mac, and why.
public struct ReadPr: Codable, Equatable, Sendable, Identifiable {
    public var key: String
    public var commit: String
    public var title: String
    public var author: String
    public var risk: String
    public var checks: String
    public var stays: String?

    /// A PR at one version of its code.
    public var id: String { "\(key)@\(commit)" }
    public var isGreen: Bool { checks == "passing" }
    /// The Mac decides this and looks again when a yes comes in. Looked at here as well, so that a high risk never even
    /// gets a button.
    public var mayApprove: Bool { isGreen && stays == nil && (risk == "low" || risk == "medium") }
}

/// A key as people read it: "web #12".
public func called(_ key: String) -> String {
    let name = key.split(separator: "/", maxSplits: 1).last.map(String.init) ?? key
    return name.replacingOccurrences(of: "#", with: " #")
}

public func count(_ n: Int, _ one: String) -> String { "\(n) \(one)\(n == 1 ? "" : "s")" }
