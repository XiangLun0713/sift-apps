import Foundation

/// You approved a PR on the watch, at one version of its code. The names are those the Mac expects.
public struct Yes: Codable, Equatable, Sendable {
    public var id: String
    public var pr: String
    public var commit: String

    /// The PR at its version, as `ReadPr.id`.
    var about: String { "\(pr)@\(commit)" }

    /// Nil for a PR that has to be approved on the Mac, so there is no way to make one for a high risk.
    public init?(to read: ReadPr, id: String) {
        guard read.mayApprove else { return nil }
        (self.id, pr, commit) = (id, read.key, read.commit)
    }
}

public enum Said: String, Codable, Sendable {
    /// On its way to the Mac.
    case waiting
    /// The Mac has it, and approves unless you undo it there.
    case taken
    /// The Mac did not offer it any more.
    case refused
}

/// What the widget and the watch show. No code and no questions, because both can be seen without unlocking the phone.
public struct Glance: Codable, Equatable, Sendable {
    public struct Next: Codable, Equatable, Sendable {
        public var key: String
        public var title: String
        public var risk: String?
        public var minutes: Int
        public init(key: String, title: String, risk: String?, minutes: Int) {
            (self.key, self.title, self.risk, self.minutes) = (key, title, risk, minutes)
        }
    }
    /// When the Mac packed it, in seconds.
    public var at: Double
    public var questions: Int
    public var minutes: Int
    public var next: Next?
    public var read: [ReadPr]
    /// What became of each yes, by the PR at its version.
    public var said: [String: Said]

    public init(at: Double, questions: Int, minutes: Int, next: Next?, read: [ReadPr], said: [String: Said]) {
        (self.at, self.questions, self.minutes) = (at, questions, minutes)
        (self.next, self.read, self.said) = (next, read, said)
    }

    public var green: [ReadPr] { read.filter(\.isGreen) }
}

extension Held {
    public var glance: Glance? {
        guard let bag else { return nil }
        let all = open()
        var prs: [PackedPr] = []
        for o in all where !prs.contains(where: { $0.key == o.pr.key }) { prs.append(o.pr) }
        return Glance(
            at: bag.at,
            questions: all.count,
            minutes: prs.reduce(0) { $0 + $1.minutes },
            next: prs.first.map { .init(key: $0.key, title: $0.title, risk: $0.risk, minutes: $0.minutes) },
            read: bag.read,
            said: said
        )
    }

    /// The PRs to tap you for: read, green, and not told before. Each version of the code counts by itself.
    public mutating func news() -> [ReadPr] {
        let new = (bag?.read ?? []).filter { $0.isGreen && !tapped.contains($0.id) }
        tapped += new.map(\.id)
        return new
    }

    /// A yes that comes in twice counts once.
    public mutating func say(_ new: Yes) {
        guard said[new.about] == nil || said[new.about] == .refused, !yes.contains(where: { $0.id == new.id }) else { return }
        yes.append(new)
        said[new.about] = .waiting
    }
    /// The Mac answered.
    public mutating func heard(_ old: Yes, _ what: Said) {
        yes.removeAll { $0.id == old.id }
        said[old.about] = what
    }
}
