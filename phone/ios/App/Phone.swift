import Foundation
import Observation
import SiftCore
import UIKit
import WidgetKit

/// The phone's side of Sift. It takes the queue from the Mac, keeps your answers until the Mac has them, and passes on
/// to the widget and the watch what they show.
@MainActor @Observable
final class Phone {
    static let shared = Phone()

    private(set) var paired: Paired?
    private(set) var held: Held
    /// Whether the Mac answered last time. Nil before the first try.
    private(set) var near: Bool?
    private(set) var problem = ""
    private var skipped: [String] = []
    @ObservationIgnored private var busy = false
    /// Something came in while the Mac was being asked.
    @ObservationIgnored private var again = false

    private init() {
        let mac = Keep.paired()
        paired = mac
        held = mac == nil ? Held() : Keep.held()
    }

    var open: [Open] { held.open(skipped: skipped) }

    private func save(_ change: (inout Held) -> Void) {
        change(&held)
        do { try Keep.put(held) } catch {
            problem = "This phone has no room to keep your answers. Free some space before you go on."
        }
        Shelf.put(held.glance)
        WidgetCenter.shared.reloadAllTimelines()
        WatchLink.shared.show(held.glance)
    }

    // Answering

    func give(_ o: Open, _ say: Answer.Say, text: String = "") {
        save { $0.give(o, say, text: text, id: UUID().uuidString, at: .now) }
        Task {
            try? await Task.sleep(for: .seconds(undoSeconds + 0.1))
            await sync()
        }
    }
    func undo(_ id: String) { save { $0.undo(id) } }
    func skip(_ o: Open) { skipped = skipped.filter { $0 != o.id } + [o.id] }

    /// You approved it on the watch, which already gave you time to undo it.
    func say(_ yes: Yes) async {
        guard paired != nil else { return }
        save { $0.say(yes) }
        await sync()
    }

    // The Mac

    func pair(_ code: Scanned) async {
        problem = ""
        do {
            let new = try await Mac.pair(code, name: UIDevice.current.model)
            guard Keep.put(new) else {
                problem = "This phone could not store the key. Try again."
                return
            }
            paired = new
            save { $0 = Held() }
            await sync()
            // Not waited for, or the queue would stand still until you answer.
            Task { await Taps.ask() }
        } catch Trouble.refused(_, let left) {
            problem =
                left.map { $0 == 0 ? "That code has ended. Show a new one on the Mac." : "That is not the code. \(count($0, "try").replacingOccurrences(of: "trys", with: "tries")) left." }
                ?? "That code has ended. Show a new one on the Mac."
        } catch {
            problem = "Your Mac did not answer. Check that both are on the same wifi, and that Sift may use the local network in Settings."
        }
    }

    /// Deletes everything here. The Mac still lists this phone until you unpair it there.
    func forget(_ why: String = "") {
        _ = Keep.put(nil)
        (paired, near, skipped) = (nil, nil, [])
        save { $0 = Held() }
        Taps.clear(keeping: [])
        problem = why
    }

    /// Hands in what is waiting, then takes the newest queue.
    func sync() async {
        guard paired != nil else { return }
        guard !busy else {
            again = true
            return
        }
        busy = true
        repeat {
            again = false
            await exchange()
        } while again && paired != nil
        busy = false
    }

    private func exchange() async {
        guard let to = paired else { return }
        do {
            let due = held.due(.now)
            if !due.isEmpty {
                try await Mac(to).handIn(due)
                save { $0.markSent(due.map(\.id)) }
            }
            for yes in held.yes { try await pass(yes, to) }
            let bag = try await Mac(to).bag()
            // You may have forgotten the Mac in the meantime.
            guard paired == to else { return }
            var green: [ReadPr] = []
            save {
                $0.unpack(bag)
                green = $0.news()
            }
            (near, problem) = (true, "")
            Taps.clear(keeping: bag.read.filter(\.isGreen).map(\.id))
            for pr in green { await Taps.tap(pr) }
        } catch Trouble.unpaired {
            if paired == to { forget("This phone is no longer paired, so its copy of the queue is deleted.") }
        } catch Trouble.refused(let status, _) {
            near = true
            // Sift has just started and is still packing.
            if status != 503 { problem = "Your Mac did not take the answers. They are still here. Update Sift on the Mac." }
        } catch is DecodingError {
            near = true
            problem = "This app does not understand your Mac. Update both."
        } catch { near = false }
    }

    private func pass(_ yes: Yes, _ to: Paired) async throws {
        do {
            try await Mac(to).say(yes)
            save { $0.heard(yes, .taken) }
        } catch Trouble.refused(409, _) { save { $0.heard(yes, .refused) } }
    }
}
