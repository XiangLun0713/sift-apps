import SiftCore
import SwiftUI

@main
struct WatchApp: App {
    @Environment(\.scenePhase) private var phase
    init() { Wrist.shared.setUp() }

    var body: some Scene {
        WindowGroup { Queue() }
            .onChange(of: phase) { _, now in if now != .active { Wrist.shared.send() } }
    }
}

private struct Queue: View {
    @State private var wrist = Wrist.shared

    var body: some View {
        NavigationStack {
            Group {
                if let (_, pr) = wrist.undoable {
                    VStack(spacing: 10) {
                        Text("Approving \(called(pr.key))").multilineTextAlignment(.center)
                        // Double Tap may take a yes back, but never give one.
                        Button("Undo") { wrist.undo() }.handGestureShortcut(.primaryAction)
                    }
                } else if let glance = wrist.glance {
                    list(glance)
                } else {
                    Text("Open Sift on your iPhone to pair it with your Mac.").multilineTextAlignment(.center)
                }
            }
            .navigationTitle("Sift")
        }
    }

    private func list(_ glance: Glance) -> some View {
        List {
            if glance.read.isEmpty { Text("A tap comes when checks pass on a PR you have read.").foregroundStyle(.secondary) }
            ForEach(glance.green + glance.read.filter { !$0.isGreen }) { pr in
                NavigationLink { One(pr: pr) } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        HStack {
                            RiskMark(risk: pr.risk)
                            Text(called(pr.key))
                        }
                        Text(state(pr)).font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            Text(glance.questions == 0 ? "No questions left" : "\(count(glance.questions, "question")) on your phone")
                .font(.footnote)
                .foregroundStyle(.secondary)
                .listRowBackground(Color.clear)
        }
    }

    private func state(_ pr: ReadPr) -> String {
        switch wrist.said(pr) {
        case .waiting: "Waiting for your Mac"
        case .taken: "Your Mac has it"
        case .refused: "Not approved"
        case nil: pr.isGreen ? "Checks passed" : pr.checks == "failing" ? "Checks failed" : "Checks running"
        }
    }
}

/// One PR you have read. Approving takes two taps on two screens, and on both of them Double Tap means Later.
private struct One: View {
    let pr: ReadPr
    @State private var sure = false
    @Environment(\.dismiss) private var dismiss

    private var said: Said? { Wrist.shared.said(pr) }
    private var words: String {
        switch said {
        case .waiting: "Your yes waits until the phone reaches your Mac."
        case .taken: "Your Mac has your yes. You can still undo it there for five seconds."
        case .refused: "Your Mac no longer offers this. Look at it there."
        case nil:
            pr.stays ?? (pr.isGreen ? "Checks passed. You have read it." : pr.checks == "failing" ? "Its checks failed." : "Its checks are still running.")
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    RiskMark(risk: pr.risk)
                    Text("\(called(pr.key)), \(pr.author)").font(.footnote).foregroundStyle(.secondary)
                }
                Text(pr.title).font(.headline)
                Text(words).font(.footnote)
                Button(pr.mayApprove ? "Later" : "Close") { dismiss() }.handGestureShortcut(.primaryAction, isEnabled: !sure)
                if pr.mayApprove, said == nil || said == .refused { Button("Approve") { sure = true } }
            }
        }
        .sheet(isPresented: $sure) {
            VStack(spacing: 10) {
                Text("Approve \(called(pr.key))?")
                Button("Later") { sure = false }.handGestureShortcut(.primaryAction)
                Button("Yes, approve") {
                    sure = false
                    dismiss()
                    Wrist.shared.approve(pr)
                }
            }
            .toolbar(.hidden)
        }
    }
}
