import SiftCore
import SwiftUI
import VisionKit

/// Pairs with the Mac: by scanning its code, which also says how to know the Mac, or by typing.
struct PairView: View {
    @State private var address = ""
    @State private var digits = ""
    @State private var scans = false
    @State private var busy = false

    var body: some View {
        Form {
            Section {
                Text("In Sift on your Mac, open Settings, then Phone, and show the code.")
                if DataScannerViewController.isSupported {
                    Button("Scan the code") { scans = true }
                }
            }
            Section {
                TextField("Address, such as studio.local", text: $address)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                TextField("The eight digits", text: $digits).keyboardType(.numberPad)
                Button("Pair") { Scanned(typed: address, code: digits).map(pair) }
                    .disabled(busy || Scanned(typed: address, code: digits) == nil)
            } header: {
                Text("Or type it")
            } footer: {
                Text("When you type it, this phone must already trust the certificate of your Mac. The Phone page in Sift says how.")
            }
        }
        .navigationTitle("Pair with your Mac")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $scans) {
            Scanner { code in
                scans = false
                pair(code)
            }
            .ignoresSafeArea()
        }
    }

    private func pair(_ code: Scanned) {
        guard !busy else { return }
        busy = true
        Task {
            await Phone.shared.pair(code)
            busy = false
        }
    }
}

private struct Scanner: UIViewControllerRepresentable {
    let found: (Scanned) -> Void

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let view = DataScannerViewController(recognizedDataTypes: [.barcode(symbologies: [.qr])], isHighlightingEnabled: true)
        view.delegate = context.coordinator
        return view
    }
    func updateUIViewController(_ view: DataScannerViewController, context _: Context) { try? view.startScanning() }
    static func dismantleUIViewController(_ view: DataScannerViewController, coordinator _: Eyes) { view.stopScanning() }
    func makeCoordinator() -> Eyes { Eyes(found) }

    final class Eyes: NSObject, DataScannerViewControllerDelegate {
        let found: (Scanned) -> Void
        private var done = false
        init(_ found: @escaping (Scanned) -> Void) { self.found = found }

        func dataScanner(_: DataScannerViewController, didAdd items: [RecognizedItem], allItems _: [RecognizedItem]) {
            for case .barcode(let code) in items {
                guard !done, let scanned = code.payloadStringValue.flatMap(Scanned.init) else { continue }
                done = true
                found(scanned)
            }
        }
    }
}
