import SiftCore
import SwiftUI
import WidgetKit

@main
struct SiftWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "queue", provider: Provider()) { entry in
            QueueView(glance: entry.glance).containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("To answer")
        .description("How many questions are left, and which PRs you have read are green.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct Entry: TimelineEntry {
    let date: Date
    let glance: Glance?
}

/// The app asks for a new picture when it has a new queue, so the widget itself fetches nothing.
struct Provider: TimelineProvider {
    private static let example = Glance(
        at: 0, questions: 3, minutes: 12,
        next: .init(key: "acme/web#12", title: "Add a long table", risk: "medium", minutes: 6), read: [], said: [:])

    func placeholder(in _: Context) -> Entry { Entry(date: .now, glance: Self.example) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: .now, glance: Shelf.read() ?? (context.isPreview ? Self.example : nil)))
    }
    func getTimeline(in _: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        completion(Timeline(entries: [Entry(date: .now, glance: Shelf.read())], policy: .never))
    }
}

struct QueueView: View {
    let glance: Glance?
    @Environment(\.widgetFamily) private var family

    private var headline: String {
        guard let glance else { return "Open Sift to pair" }
        return glance.questions == 0 ? "All answered" : count(glance.questions, "question")
    }
    private var green: String? {
        guard let n = glance?.green.count, n > 0 else { return nil }
        return "\(n) green, read"
    }
    private var about: String { glance.map { $0.questions == 0 ? "" : "About \($0.minutes) min" } ?? "" }

    var body: some View {
        switch family {
        case .accessoryInline: Text(green ?? headline)
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Text(glance.map { "\($0.questions)" } ?? "?").font(.title2.weight(.semibold))
                    Text("to answer").font(.system(size: 9))
                }
            }
            .accessibilityElement()
            .accessibilityLabel(headline)
        case .accessoryRectangular:
            VStack(alignment: .leading) {
                Text(headline).font(.headline)
                Text(green ?? about)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default: home
        }
    }

    private var home: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(headline).font(.headline)
            if !about.isEmpty { Text(about).font(.subheadline).foregroundStyle(.secondary) }
            if let next = glance?.next {
                HStack {
                    RiskMark(risk: next.risk)
                    Text(called(next.key)).font(.caption).foregroundStyle(.secondary)
                }
                .padding(.top, 2)
                Text(next.title).font(.subheadline).lineLimit(2).privacySensitive()
            }
            Spacer(minLength: 0)
            if let green { Text(green).font(.caption.weight(.semibold)) }
            if let glance {
                Text("Packed \(Date(timeIntervalSince1970: glance.at), format: .dateTime.hour().minute())")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
