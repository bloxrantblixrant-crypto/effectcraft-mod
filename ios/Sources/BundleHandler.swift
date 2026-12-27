import Foundation
import WebKit

/// Serves the bundled web build over `app://`. file:// URLs cannot load WebAssembly
/// properly on iOS (fetch + WebAssembly.instantiateStreaming are blocked), so the whole
/// site is served from this handler with real MIME types — `application/wasm` for the
/// engine is what makes `instantiateStreaming` work offline.
final class BundleHandler: NSObject, WKURLSchemeHandler {
    private let types = [
        "html": "text/html", "js": "text/javascript", "mjs": "text/javascript",
        "css": "text/css", "wasm": "application/wasm", "json": "application/json",
        "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg",
        "jpeg": "image/jpeg", "webp": "image/webp", "webmanifest": "application/manifest+json",
        "mp3": "audio/mpeg", "wav": "audio/wav", "mp4": "video/mp4",
        "woff2": "font/woff2", "map": "application/json", "txt": "text/plain",
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url,
              url.scheme == "app",
              let root = Bundle.main.resourceURL?.appendingPathComponent("Web", isDirectory: true) else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        var path = String(url.path.drop(while: { $0 == "/" }))
        // A page saved from the GitHub Pages copy may carry the repository prefix.
        if path.hasPrefix("effectcraft-mod/") { path.removeFirst("effectcraft-mod/".count) }
        if path.isEmpty { path = "index.html" }
        // No escaping the Web folder.
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }

        let data = try? Data(contentsOf: file, options: .mappedIfSafe)
        let ext = file.pathExtension.lowercased()
        var encoding: String?
        if ["html", "js", "mjs", "css", "json", "svg", "webmanifest", "txt", "map"].contains(ext) { encoding = "utf-8" }
        let response = URLResponse(
            url: url,
            mimeType: types[ext] ?? "application/octet-stream",
            expectedContentLength: data?.count ?? 0,
            textEncodingName: encoding
        )
        task.didReceive(response)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
