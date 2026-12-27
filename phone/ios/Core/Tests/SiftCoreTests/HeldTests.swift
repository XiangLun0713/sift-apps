import Foundation
import Testing

@testable import SiftCore

func made() throws -> Bag {
    let file = try #require(Bundle.module.url(forResource: "Made/bag", withExtension: "json"))
    return try JSONDecoder().decode(Bag.self, from: Data(contentsOf: file))
}
let start = Date(timeIntervalSince1970: 1_767_776_400)

@Test func aQueueFromTheMacIsRead() throws {
    let bag = try made()
    #expect(bag.prs.map(\.key) == ["acme/web#13"])
    #expect(bag.prs[0].questions.map(\.line) == [2, 3])
    #expect(bag.prs[0].questions[0].unsure == "Not sure about this one")
    #expect(bag.read.map(\.risk) == ["medium", "high", "low"])
}

@Test func anAnswerCanBeTakenBackForFiveSecondsAndThenGoesToTheMac() throws {
    var held = Held(bag: try made())
    held.give(held.open()[0], .fine, id: "a", at: start)
    #expect(held.open().count == 1)
    #expect(held.due(start + 4.9).isEmpty && held.undoable(start + 4.9) != nil)
    #expect(held.due(start + 5).map(\.id) == ["a"] && held.undoable(start + 5) == nil)
    held.undo("a")
    #expect(held.open().count == 2 && held.due(start + 60).isEmpty)
}

@Test func anAnswerStaysUntilTheMacHasItAndNoLongerAsks() throws {
    let bag = try made()
    var held = Held(bag: bag)
    held.give(held.open()[0], .ask, id: "a", at: start)
    var without = bag
    without.prs = []
    held.unpack(without)
    #expect(held.waiting == 1)
    held.markSent(["a"])
    held.unpack(bag)
    #expect(held.open().count == 1, "the Mac has it, but had not packed again yet")
    held.unpack(without)
    #expect(held.given.isEmpty)
    // What went to the Mac cannot be taken back here any more.
    held.unpack(bag)
    held.give(held.open()[0], .fine, id: "b", at: start)
    held.markSent(["b"])
    held.undo("b")
    #expect(held.given.count == 1)
}

@Test func anAnswerToOlderCodeDoesNotCountForTheNew() throws {
    var bag = try made()
    var held = Held(bag: bag)
    held.give(held.open()[0], .fine, id: "a", at: start)
    bag.prs[0].commit = "new"
    held.unpack(bag)
    #expect(held.open().count == 2)
}

@Test func whatYouSkippedComesLast() throws {
    let held = Held(bag: try made())
    let all = held.open().map(\.id)
    #expect(held.open(skipped: [all[0]]).map(\.id) == [all[1], all[0]])
    #expect(held.open(skipped: [all[0], all[1]]).map(\.id) == all)
}

@Test func anAnswerIsWrittenAsTheMacReadsIt() throws {
    var held = Held(bag: try made())
    held.give(held.open()[0], .ask, text: "Why?", id: "a", at: start)
    let written = try JSONSerialization.jsonObject(with: JSONEncoder().encode(held.due(start + 9)[0]))
    // The Mac refuses an answer with anything else in it.
    #expect(Set((written as? [String: Any] ?? [:]).keys) == ["id", "pr", "commit", "question", "say", "text"])
}
