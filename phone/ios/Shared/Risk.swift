import SwiftUI

/// The risk as one to three bars, so that it can be told without the colour. Colour means risk here and nothing else.
struct RiskMark: View {
    let risk: String?

    private var level: Int { ["low": 1, "medium": 2, "high": 3][risk ?? ""] ?? 0 }
    private var colour: Color { [.secondary, .green, .orange, .red][level] }

    var body: some View {
        HStack(alignment: .bottom, spacing: 2) {
            ForEach(1..<4) { n in
                RoundedRectangle(cornerRadius: 1)
                    .fill(n <= level ? colour : Color.secondary.opacity(0.3))
                    .frame(width: 3, height: 4 + CGFloat(n) * 2)
            }
        }
        .accessibilityElement()
        .accessibilityLabel(level == 0 ? "Risk not known" : "\((risk ?? "").capitalized) risk")
    }
}
