import Foundation

/// An answer, or a yes, can be taken back for this long, and only then goes on.
public let undoSeconds: Double = 5

public struct Answer: Codable, Equatable, Sendable {
    public enum Say: String, Codable, Sendable { case fine, ask }
    public var id: String
    public var pr: String
    public var commit: String
    public var question: String
    public var say: Say
    public var text: String
}

/// `sent` once the Mac has it. It stays until the Mac packs a queue without the question, or it would show again.
public struct Given: Codable, Equatable, Sendable {
    public var answer: Answer
    public var at: Date
    public var sent = false

    func isFor(_ pr: PackedPr, _ q: Question) -> Bool {
        answer.pr == pr.key && answer.commit == pr.commit && answer.question == q.name
    }
}

/// A question that is still open, with its PR.
public struct Open: Equatable, Sendable, Identifiable {
    public var pr: PackedPr
    public var q: Question
    public var id: String { "\(pr.key)@\(pr.commit):\(q.name)" }
}

/// All that the phone keeps about the queue. It follows `phone/outbox.ts`, which does the same for the page.
public struct Held: Codable, Equatable, Sendable {
    public var bag: Bag?
    public var given: [Given] = []
    /// What you approved on the watch and the Mac has not heard yet.
    public var yes: [Yes] = []
    /// What became of each yes, by the PR at its version.
    public var said: [String: Said] = [:]
    /// The PRs the watch has tapped you for, so that it does so once.
    public var tapped: [String] = []

    public init(bag: Bag? = nil) { self.bag = bag }

    /// The questions without an answer. Those you skipped come last.
    public func open(skipped: [String] = []) -> [Open] {
        let all = (bag?.prs ?? []).flatMap { pr in
            pr.questions.filter { q in !given.contains { $0.isFor(pr, q) } }.map { Open(pr: pr, q: $0) }
        }
        let late = { (o: Open) in skipped.lastIndex(of: o.id) ?? -1 }
        return all.enumerated()
            .sorted { (late($0.element), $0.offset) < (late($1.element), $1.offset) }
            .map(\.element)
    }

    public mutating func give(_ o: Open, _ say: Answer.Say, text: String = "", id: String, at: Date) {
        let answer = Answer(id: id, pr: o.pr.key, commit: o.pr.commit, question: o.q.name, say: say, text: text)
        given.append(Given(answer: answer, at: at))
    }

    /// Those the Mac may have now.
    public func due(_ now: Date) -> [Answer] {
        given.filter { !$0.sent && now.timeIntervalSince($0.at) >= undoSeconds }.map(\.answer)
    }

    public var waiting: Int { given.count { !$0.sent } + yes.count }

    /// The last answer, while it can still be taken back.
    public func undoable(_ now: Date) -> Given? {
        guard let last = given.last, !last.sent, now.timeIntervalSince(last.at) < undoSeconds else { return nil }
        return last
    }
    public mutating func undo(_ id: String) {
        given.removeAll { $0.answer.id == id && !$0.sent }
    }

    public mutating func markSent(_ ids: [String]) {
        for i in given.indices where ids.contains(given[i].answer.id) { given[i].sent = true }
    }

    /// A newer queue. What the Mac has and no longer asks can go. What it has not got yet always stays.
    public mutating func unpack(_ new: Bag) {
        bag = new
        given.removeAll { g in
            g.sent && !new.prs.contains { pr in pr.questions.contains { g.isFor(pr, $0) } }
        }
        let read = Set(new.read.map(\.id))
        tapped.removeAll { !read.contains($0) }
        said = said.filter { read.contains($0.key) || $0.value == .waiting }
    }
}
