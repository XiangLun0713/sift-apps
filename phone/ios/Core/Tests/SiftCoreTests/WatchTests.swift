import Foundation
import Testing

@testable import SiftCore

@Test func theWatchTapsOnceForEachVersionThatIsReadAndGreen() throws {
    var bag = try made()
    var held = Held(bag: bag)
    #expect(held.news().map(\.key) == ["acme/web#12", "acme/web#14"], "#15 is still running")
    #expect(held.news().isEmpty)
    bag.read[2].checks = "passing"
    held.unpack(bag)
    #expect(held.news().map(\.key) == ["acme/web#15"])
    bag.read[0].commit = "new"
    held.unpack(bag)
    #expect(held.news().map(\.key) == ["acme/web#12"])
}

@Test func thereIsNoYesForAHighRisk() throws {
    let read = try made().read
    #expect(read.map(\.mayApprove) == [true, false, false])
    #expect(Yes(to: read[1], id: "a") == nil && Yes(to: read[2], id: "a") == nil)
    // Also when the Mac forgot to say that it stays there.
    for risk in ["high", "unknown", ""] {
        var forgot = read[0]
        forgot.risk = risk
        #expect(Yes(to: forgot, id: "a") == nil)
    }
    var stays = read[0]
    stays.stays = "It changes a line you guard."
    #expect(Yes(to: stays, id: "a") == nil)
    let yes = try #require(Yes(to: read[0], id: "a"))
    let written = try JSONSerialization.jsonObject(with: JSONEncoder().encode(yes)) as? [String: String]
    #expect(written == ["id": "a", "pr": "acme/web#12", "commit": read[0].commit])
}

@Test func aYesWaitsUntilTheMacHeardItAndCountsOnce() throws {
    var held = Held(bag: try made())
    let read = held.bag!.read[0]
    held.say(try #require(Yes(to: read, id: "a")))
    held.say(try #require(Yes(to: read, id: "a")))
    held.say(try #require(Yes(to: read, id: "b")))
    #expect(held.yes.map(\.id) == ["a"])
    #expect(held.glance?.said == [read.id: .waiting])
    held.heard(held.yes[0], .taken)
    #expect(held.yes.isEmpty && held.glance?.said == [read.id: .taken])
    // The Mac has not packed again yet, and the watch must not send it a second time.
    held.unpack(held.bag!)
    held.say(try #require(Yes(to: read, id: "c")))
    #expect(held.yes.isEmpty)
    var without = held.bag!
    without.read = []
    held.unpack(without)
    #expect(held.said.isEmpty)
}

@Test func theWidgetCountsWhatIsLeftAndHoldsNoCode() throws {
    var held = Held(bag: try made())
    let glance = try #require(held.glance)
    #expect(glance.questions == 2 && glance.minutes == held.bag!.prs[0].minutes)
    #expect(glance.next?.key == "acme/web#13" && glance.green.count == 2)
    let text = String(decoding: try JSONEncoder().encode(glance), as: UTF8.self)
    #expect(!text.contains("Is line 2 right?") && !text.contains("token.ts"))
    for (i, o) in held.open().enumerated() { held.give(o, .fine, id: "\(i)", at: start) }
    #expect(held.glance?.questions == 0 && held.glance?.next == nil && held.glance?.minutes == 0)
    #expect(Held().glance == nil)
}

@Test func namesAreReadAsPeopleDo() {
    #expect(called("acme/web#12") == "web #12")
    #expect(count(1, "question") == "1 question" && count(0, "question") == "0 questions")
}
