import Foundation
import Observation
import SiftCore
import WatchConnectivity

/// The watch's side: it shows what the phone sent last, and hands your yes to the phone.
@MainActor @Observable
final class Wrist: NSObject {
    static let shared = Wrist()

    private(set) var glance: Glance?
    /// A yes that can still be taken back.
    private(set) var undoable: (yes: Yes, pr: ReadPr)?
    /// Those that left the watch, until the phone says what became of them.
    private(set) var sent: Set<String> = []
    @ObservationIgnored private var timer: Task<Void, Never>?

    override private init() {
        super.init()
        glance = UserDefaults.standard.string(forKey: "glance").flatMap { Data(base64Encoded: $0) }.flatMap(Self.read)
    }
    func setUp() {
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    private nonisolated static func read(_ data: Data) -> Glance? { try? JSONDecoder().decode(Glance.self, from: data) }
    private func take(_ data: Data?) {
        glance = data.flatMap(Self.read)
        sent = sent.filter { id in glance?.said[id] == nil && glance?.read.contains { $0.id == id } == true }
        UserDefaults.standard.set(data?.base64EncodedString(), forKey: "glance")
    }

    func said(_ pr: ReadPr) -> Said? { glance?.said[pr.id] ?? (sent.contains(pr.id) ? .waiting : nil) }

    /// Only after two taps, and there is no yes for what has to stay on the Mac.
    func approve(_ pr: ReadPr) {
        send()
        guard let yes = Yes(to: pr, id: UUID().uuidString) else { return }
        undoable = (yes, pr)
        timer = Task {
            try? await Task.sleep(for: .seconds(undoSeconds))
            if !Task.isCancelled { send() }
        }
    }
    func undo() {
        timer?.cancel()
        undoable = nil
    }
    /// Also when you lower your wrist, because the watch may stop the app before the five seconds are over. The Mac
    /// gives five of its own before anything reaches GitHub.
    func send() {
        timer?.cancel()
        guard let (yes, pr) = undoable, let data = try? JSONEncoder().encode(yes) else { return }
        undoable = nil
        sent.insert(pr.id)
        let said = ["yes": data]
        // The slow way arrives also when the phone is away. A yes that comes twice counts once.
        WCSession.default.transferUserInfo(said)
        if WCSession.default.isReachable { WCSession.default.sendMessage(said, replyHandler: { _ in }, errorHandler: { _ in }) }
    }
}

extension Wrist: WCSessionDelegate {
    nonisolated func session(_ session: WCSession, activationDidCompleteWith _: WCSessionActivationState, error _: Error?) {
        let data = session.receivedApplicationContext["glance"] as? Data
        if let data { Task { @MainActor in take(data) } }
    }
    nonisolated func session(_: WCSession, didReceiveApplicationContext context: [String: Any]) {
        let data = context["glance"] as? Data
        Task { @MainActor in take(data) }
    }
}
