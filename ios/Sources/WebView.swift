import SwiftUI
import WebKit

struct WebView: UIViewRepresentable {
    /// The loopback server behind the app: started once, before the first load.
    private static let server: LocalServer? = {
        guard let root = Bundle.main.resourceURL?.appendingPathComponent("Web", isDirectory: true) else { return nil }
        let server = try? LocalServer(root: root)
        server?.start()
        return server
    }()

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // Fallback origin in case the loopback server could not start.
        config.setURLSchemeHandler(BundleHandler(), forURLScheme: "app")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        // Persistent website data: projects, imports and settings survive relaunches.
        config.websiteDataStore = .default()

        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.isScrollEnabled = false
        view.scrollView.bouncesZoom = false

        let port = Self.server?.port ?? 0
        let url = port > 0
            ? URL(string: "http://127.0.0.1:\(port)/index.html")
            : URL(string: "app://local/index.html")
        if let url { view.load(URLRequest(url: url)) }
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    /// Handles file exports: saves the download, then opens the share sheet
    /// (so renders and saved projects land in the Files app).
    final class Coordinator: NSObject, WKNavigationDelegate, WKDownloadDelegate {
        private var file: URL?

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            decisionHandler(action.shouldPerformDownload ? .download : .allow)
        }

        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction,
                     didBecome download: WKDownload) {
            download.delegate = self
        }

        func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                      suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(suggestedFilename)
            try? FileManager.default.removeItem(at: url)
            file = url
            completionHandler(url)
        }

        func downloadDidFinish(_ download: WKDownload) {
            guard let file,
                  let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
                  let root = scene.windows.first?.rootViewController else { return }
            let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = root.view
            sheet.popoverPresentationController?.sourceRect =
                CGRect(x: root.view.bounds.midX, y: root.view.bounds.midY, width: 1, height: 1)
            root.present(sheet, animated: true)
        }
    }
}
