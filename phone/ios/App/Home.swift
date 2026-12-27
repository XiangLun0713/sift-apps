import SiftCore
import SwiftUI

struct Home: View {
    @State private var phone = Phone.shared
    @State private var showsRead = false
    @State private var asksToForget = false

    var body: some View {
        NavigationStack {
            Group {
                if phone.paired == nil {
                    PairView()
                } else if let first = phone.open.first {
                    QuestionView(open: first, left: phone.open.count).id(first.id)
                } else {
                    Done(bag: phone.held.bag, near: phone.near)
                }
            }
            .safeAreaInset(edge: .top) { status }
            .safeAreaInset(edge: .bottom) { UndoBar() }
            .toolbar { if phone.paired != nil { tools } }
        }
        .sheet(isPresented: $showsRead) { ReadList() }
        .confirmationDialog("Forget this Mac?", isPresented: $asksToForget, titleVisibility: .visible) {
            Button("Forget it", role: .destructive) { phone.forget() }
        } message: {
            Text("The queue and answers that are still waiting are deleted from this phone.")
        }
    }

    @ViewBuilder private var status: some View {
        VStack(alignment: .leading, spacing: 4) {
            if phone.paired != nil { Text(whereabouts).font(.footnote).foregroundStyle(.secondary) }
            if !phone.problem.isEmpty { Text(phone.problem).font(.callout.weight(.semibold)) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 20)
        .padding(.vertical, 6)
        .background(.bar)
    }

    private var whereabouts: String {
        let waiting = phone.held.waiting
        let more = waiting > 0 ? " \(count(waiting, "answer")) waiting for it." : ""
        if phone.near == true { return "Your Mac is in reach.\(more)" }
        guard let bag = phone.held.bag else { return "Looking for your Mac.\(more)" }
        let at = Date(timeIntervalSince1970: bag.at).formatted(date: .omitted, time: .shortened)
        return "Packed at \(at).\(phone.near == false ? " Your Mac is out of reach." : "")\(more)"
    }

    @ToolbarContentBuilder private var tools: some ToolbarContent {
        ToolbarItem(placement: .topBarLeading) {
            let read = phone.held.bag?.read ?? []
            if !read.isEmpty { Button("Read, \(read.count)") { showsRead = true } }
        }
        ToolbarItem(placement: .topBarTrailing) {
            Menu("More", systemImage: "ellipsis") {
                Button("Forget this Mac", role: .destructive) { asksToForget = true }
            }
        }
    }
}

private struct Done: View {
    let bag: Bag?
    let near: Bool?

    var body: some View {
        if let bag {
            ContentUnavailableView {
                Text("No questions left").font(.title2)
            } description: {
                Text("Finish the reviews on your Mac. Nothing is posted before you do.")
                if bag.more > 0 { Text("\(count(bag.more, "pull request")) without questions to read there.") }
            }
        } else {
            ContentUnavailableView {
                Text(near == false ? "Your Mac is out of reach" : "Fetching your queue").font(.title2)
            } description: {
                Text("Keep both on the same wifi, with Sift open on the Mac.")
            }
        }
    }
}

/// The last answer, for as long as it can be taken back.
private struct UndoBar: View {
    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.5)) { time in
            if let last = Phone.shared.held.undoable(time.date) {
                HStack {
                    Text(last.answer.say == .fine ? "Marked as fine" : "Asked")
                    Spacer()
                    Button("Undo") { Phone.shared.undo(last.answer.id) }.fontWeight(.semibold)
                }
                .padding()
                .background(.regularMaterial, in: .rect(cornerRadius: 14))
                .padding(.horizontal)
            }
        }
    }
}

/// The PRs of which you answered everything, and what their checks say. Approving is for the Mac, or for the watch.
private struct ReadList: View {
    var body: some View {
        NavigationStack {
            List(Phone.shared.held.bag?.read ?? []) { pr in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        RiskMark(risk: pr.risk)
                        Text(called(pr.key))
                        Spacer()
                        Text(pr.isGreen ? "Checks passed" : pr.checks == "failing" ? "Checks failed" : "Checks running")
                    }
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    Text(pr.title)
                    if pr.isGreen {
                        Text(pr.stays ?? "Approve it on your watch, or on your Mac.").font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Read")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}
