import BackgroundTasks
import SiftCore
import SwiftUI

private let refresh = "dev.sift.phone.refresh"

@main
struct SiftApp: App {
    @Environment(\.scenePhase) private var phase

    init() {
        Taps.setUp()
        WatchLink.shared.setUp()
    }

    var body: some Scene {
        WindowGroup {
            Home()
                .task(id: phase) {
                    guard phase == .active else { return }
                    #if DEBUG
                    // A simulator has no camera: `simctl launch booted dev.sift.phone -pair <what the code says>`.
                    if Phone.shared.paired == nil, let code = UserDefaults.standard.string(forKey: "pair").flatMap(Scanned.init) {
                        await Phone.shared.pair(code)
                    }
                    #endif
                    while !Task.isCancelled {
                        await Phone.shared.sync()
                        try? await Task.sleep(for: .seconds(20))
                    }
                }
        }
        .onChange(of: phase) { _, now in if now == .background { plan() } }
        .backgroundTask(.appRefresh(refresh)) {
            plan()
            await Phone.shared.sync()
        }
    }
}

/// Asks iOS for a refresh. It chooses the moment itself, and gives more of them to an app you open often.
private func plan() {
    let ask = BGAppRefreshTaskRequest(identifier: refresh)
    ask.earliestBeginDate = .now + 15 * 60
    try? BGTaskScheduler.shared.submit(ask)
}
