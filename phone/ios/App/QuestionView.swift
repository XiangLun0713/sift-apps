import SiftCore
import SwiftUI

/// One question, the lines it is about, and the two answers.
struct QuestionView: View {
    let open: Open
    let left: Int
    @State private var words = ""

    private var own: Bool { open.q.comment.isEmpty }
    private var phone: Phone { .shared }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    RiskMark(risk: open.pr.risk)
                    Text("\(called(open.pr.key)) by \(open.pr.author)")
                    Spacer()
                    Text("\(left) left")
                }
                .font(.footnote)
                .foregroundStyle(.secondary)
                // Serif means that Claude wrote it.
                claude(open.q.question).font(.system(.title2, design: .serif)).accessibilityAddTraits(.isHeader)
                claude(open.q.why).font(.system(.body, design: .serif))
                if let unsure = open.q.unsure { Text("\(open.pr.author) said: \(unsure)") }
                Text("\(open.q.path):\(open.q.line)").font(.footnote).foregroundStyle(.secondary)
                Code(lines: open.q.code)
                if own {
                    TextField("What to ask \(open.pr.author)", text: $words, axis: .vertical)
                        .lineLimit(3...8)
                        .textFieldStyle(.roundedBorder)
                } else {
                    Text("Asking puts this in your review: “\(open.q.comment)”").font(.footnote).foregroundStyle(.secondary)
                }
                DisclosureGroup(open.pr.title) {
                    claude(open.pr.summary.isEmpty ? "There is no summary yet." : open.pr.summary)
                        .font(.system(.body, design: .serif))
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(20)
        }
        .safeAreaInset(edge: .bottom) { answers }
    }

    private var answers: some View {
        HStack {
            Button { phone.give(open, .fine) } label: { Text("It’s fine").frame(maxWidth: .infinity) }
                .buttonStyle(.borderedProminent)
            Button {
                phone.give(open, .ask, text: own ? words.trimmingCharacters(in: .whitespacesAndNewlines) : "")
            } label: { Text("Ask").frame(maxWidth: .infinity) }
                .buttonStyle(.bordered)
                .disabled(own && words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            if left > 1 { Button("Skip") { phone.skip(open) }.padding(.horizontal, 8) }
        }
        .controlSize(.large)
        .tint(.primary)
        .padding()
        .background(.bar)
    }

    /// Only code between backticks is set apart. Links and anything else in the text stay plain text.
    private func claude(_ text: String) -> Text {
        text.split(separator: "`", omittingEmptySubsequences: false).enumerated().reduce(Text(verbatim: "")) { all, part in
            let said = Text(verbatim: String(part.element))
            return Text("\(all)\(part.offset % 2 == 1 ? said.monospaced() : said)")
        }
    }
}

private struct Code: View {
    let lines: [CodeLine]

    var body: some View {
        if lines.isEmpty {
            Text("The code is too long to pack. Skip it and look on your Mac.")
        } else {
            ScrollView(.horizontal) {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                        Text(verbatim: "\(line.type) \(line.text)")
                            .padding(.horizontal, 10)
                            .padding(.vertical, 2)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(line.type == "+" ? Color.green.opacity(0.14) : line.type == "-" ? Color.red.opacity(0.14) : .clear)
                    }
                }
                .font(.system(.footnote, design: .monospaced))
                .padding(.vertical, 8)
            }
            .background(Color(.secondarySystemBackground), in: .rect(cornerRadius: 10))
        }
    }
}
