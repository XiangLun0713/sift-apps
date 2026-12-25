import SiftCore
import UserNotifications

/// The tap when checks pass on a PR you have read. The phone shows it, and a paired watch copies it while the phone is
/// locked, so nothing here goes through a server.
final class Taps: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Taps()
    private static let kind = "green"
    private static let later = "later"
    private static var center: UNUserNotificationCenter { .current() }

    /// "Later" is the only button. Double Tap on a watch presses the first one that is safe, so there must never be an
    /// Approve here.
    static func setUp() {
        center.delegate = shared
        let button = UNNotificationAction(identifier: later, title: "Later")
        center.setNotificationCategories([
            UNNotificationCategory(identifier: kind, actions: [button], intentIdentifiers: [])
        ])
    }
    static func ask() async { _ = try? await center.requestAuthorization(options: [.alert, .sound]) }

    static func tap(_ pr: ReadPr) async {
        let words = UNMutableNotificationContent()
        words.title = "\(called(pr.key)) is green"
        words.subtitle = pr.title
        words.body = "You have read it. \(pr.stays ?? "Approve it on your watch, or on your Mac.")"
        words.sound = .default
        words.categoryIdentifier = kind
        try? await center.add(UNNotificationRequest(identifier: pr.id, content: words, trigger: nil))
    }

    /// Takes back those that are no longer true, such as after a push.
    static func clear(keeping ids: [String]) {
        Task {
            let shown = await center.deliveredNotifications().map(\.request.identifier)
            let coming = await center.pendingNotificationRequests().map(\.identifier)
            center.removeDeliveredNotifications(withIdentifiers: shown.filter { !ids.contains($0) })
            center.removePendingNotificationRequests(withIdentifiers: coming.filter { !ids.contains($0) })
        }
    }

    func userNotificationCenter(_: UNUserNotificationCenter, didReceive said: UNNotificationResponse) async {
        guard said.actionIdentifier == Self.later else { return }
        let old = said.notification.request
        let inAnHour = UNTimeIntervalNotificationTrigger(timeInterval: 3600, repeats: false)
        try? await Self.center.add(
            UNNotificationRequest(identifier: old.identifier, content: old.content, trigger: inAnHour))
    }
}
