import Foundation
import Network

/// A tiny loopback HTTP server for the bundled web build.
///
/// Serving over http://127.0.0.1 (instead of a custom URL scheme) is what makes the whole
/// web platform work inside the app: ES-module scripts, web workers, `fetch()`,
/// `WebAssembly.instantiateStreaming` and IndexedDB all behave exactly as on the site, and
/// the cross-origin-isolation headers let the engine use its worker threads.
final class LocalServer {
    private let root: URL
    private let listener: NWListener
    private let queue = DispatchQueue(label: "ec.localserver")
    private let ready = DispatchSemaphore(value: 0)
    private(set) var port: UInt16 = 0
    private var started = false

    private let types: [String: String] = [
        "html": "text/html", "js": "text/javascript", "mjs": "text/javascript",
        "css": "text/css", "wasm": "application/wasm", "json": "application/json",
        "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg",
        "jpeg": "image/jpeg", "webp": "image/webp", "webmanifest": "application/manifest+json",
        "mp3": "audio/mpeg", "wav": "audio/wav", "mp4": "video/mp4",
        "woff2": "font/woff2", "map": "application/json", "txt": "text/plain",
    ]
    private let textTypes: Set<String> = ["html", "js", "mjs", "css", "json", "svg", "webmanifest", "txt", "map"]

    init(root: URL) throws {
        self.root = root
        listener = try NWListener(using: .tcp, on: .any)
    }

    /// Starts the listener and blocks (up to 5 s) until the loopback port is known.
    func start() {
        guard !started else { return }
        started = true
        listener.newConnectionHandler = { [weak self] in self?.accept($0) }
        listener.stateUpdateHandler = { [weak self] state in
            guard let self else { return }
            switch state {
            case .ready:
                self.port = self.listener.port?.rawValue ?? 0
                self.ready.signal()
            case .failed, .cancelled:
                self.ready.signal()
            default:
                break
            }
        }
        listener.start(queue: queue)
        _ = ready.wait(timeout: .now() + 5)
    }

    private func accept(_ connection: NWConnection) {
        connection.start(queue: queue)
        receiveRequest(connection)
    }

    private func receiveRequest(_ connection: NWConnection, buffer: Data = Data()) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] data, _, isComplete, error in
            guard let self else { return }
            var buf = buffer
            if let data { buf.append(data) }
            if let headEnd = buf.range(of: Data("\r\n\r\n".utf8)) {
                let head = String(decoding: buf[buf.startIndex..<headEnd.lowerBound], as: UTF8.self)
                self.respond(self.requestPath(head), on: connection)
            } else if buf.count > 64 * 1024 || isComplete || error != nil {
                connection.cancel()
            } else {
                self.receiveRequest(connection, buffer: buf)
            }
        }
    }

    private func requestPath(_ head: String) -> String {
        let line = head.split(separator: "\r\n").first.map(String.init) ?? ""
        let parts = line.split(separator: " ")
        guard parts.count > 1 else { return "" }
        var path = String(parts[1])
        if let mark = path.firstIndex(of: "?") { path = String(path[..<mark]) }
        path = path.removingPercentEncoding ?? path
        if path.hasPrefix("/") { path.removeFirst() }
        if path.isEmpty { path = "index.html" }
        if path.hasPrefix("effectcraft-mod/") { path.removeFirst("effectcraft-mod/".count) }
        return path
    }

    private func respond(_ rawPath: String, on connection: NWConnection) {
        var path = rawPath
        if path.isEmpty { path = "index.html" }
        var fileURL = root.appendingPathComponent(path).standardizedFileURL
        var isDir: ObjCBool = false
        if FileManager.default.fileExists(atPath: fileURL.path, isDirectory: &isDir), isDir.boolValue {
            fileURL = fileURL.appendingPathComponent("index.html")
        }
        guard fileURL.path.hasPrefix(root.standardizedFileURL.path),
              FileManager.default.fileExists(atPath: fileURL.path),
              let data = try? Data(contentsOf: fileURL, options: .mappedIfSafe) else {
            send(head: "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", body: Data(), on: connection)
            return
        }
        let ext = fileURL.pathExtension.lowercased()
        let mime = types[ext] ?? "application/octet-stream"
        var head = "HTTP/1.1 200 OK\r\nContent-Type: \(mime)\r\nContent-Length: \(data.count)\r\n"
        if textTypes.contains(ext) { head += "X-Content-Type-Options: nosniff\r\n" }
        // Cross-origin isolation: the engine's worker threads need SharedArrayBuffer.
        head += "Cross-Origin-Opener-Policy: same-origin\r\n"
        head += "Cross-Origin-Embedder-Policy: require-corp\r\n"
        head += "Cross-Origin-Resource-Policy: same-origin\r\n"
        head += "Connection: close\r\n\r\n"
        send(head: head, body: data, on: connection)
    }

    private func send(head: String, body: Data, on connection: NWConnection) {
        var payload = Data(head.utf8)
        payload.append(body)
        sendChunk(connection, payload)
    }

    /// Sends in 512 KB chunks so the 58 MB engine never stalls in one huge send.
    private func sendChunk(_ connection: NWConnection, _ data: Data) {
        guard !data.isEmpty else { connection.cancel(); return }
        let chunk = data.prefix(512 * 1024)
        let rest = Data(data.dropFirst(chunk.count))
        connection.send(content: chunk, completion: .contentProcessed { [weak self] error in
            guard let self else { return }
            if error != nil { connection.cancel(); return }
            if rest.isEmpty { connection.cancel() } else { self.sendChunk(connection, rest) }
        })
    }
}
