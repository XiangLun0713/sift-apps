import Foundation
import SiftCore
import WatchConnectivity

/// The watch only talks to the phone, over Apple's own link between the two.
final class WatchLink: NSObject, WCSessionDelegate {
    static let shared = WatchLink()

    func setUp() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    /// The watch gets the newest one when it next wakes. Older ones are dropped by the system.
    func show(_ glance: Glance?) {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated,
            WCSession.default.isWatchAppInstalled
        else { return }
        let data = glance.flatMap { try? JSONEncoder().encode($0) }
        try? WCSession.default.updateApplicationContext(data.map { ["glance": $0] } ?? [:])
    }

    private func take(_ said: [String: Any]) async {
        guard let data = said["yes"] as? Data, let yes = try? JSONDecoder().decode(Yes.self, from: data) else { return }
        await Phone.shared.say(yes)
    }

    private func again() { Task { @MainActor in self.show(Phone.shared.held.glance) } }
    func session(_: WCSession, activationDidCompleteWith _: WCSessionActivationState, error _: Error?) { again() }
    func sessionWatchStateDidChange(_: WCSession) { again() }
    func sessionDidBecomeInactive(_: WCSession) {}
    func sessionDidDeactivate(_: WCSession) { WCSession.default.activate() }

    func session(_: WCSession, didReceiveUserInfo said: [String: Any]) { Task { await take(said) } }
    /// Answered once the Mac was asked, because the system lets the app run until then.
    func session(_: WCSession, didReceiveMessage said: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        Task {
            await take(said)
            replyHandler([:])
        }
    }
}
