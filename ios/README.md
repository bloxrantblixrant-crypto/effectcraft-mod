# EffectCraft Mod — iOS app (SwiftUI + WKWebView)

The whole web app (the Rust engine compiled to WebAssembly, plus the Rebound-style Mod
overlay) is wrapped in a native SwiftUI shell and compiled into an **unsigned .ipa** by
GitHub Actions — ready for sideloading with AltStore, SideStore or Sideloadly.

## How it works

- `cargo xtask web` compiles the Rust workspace to `wasm32-unknown-unknown` and produces
  the finished site in `target/web/dist/` (index.html, `effectcraft_web.js`,
  `effectcraft_web_bg.wasm`, snippets, the Mod overlay).
- The site is copied into `ios/Web/`, which XcodeGen packs into the app bundle as a
  folder reference.
- The SwiftUI app starts a tiny loopback HTTP server (`Sources/LocalServer.swift`) and loads
  `http://127.0.0.1:<port>/index.html`. Serving over loopback — instead of a custom URL
  scheme — is what makes everything work inside WKWebView: ES-module scripts, web workers,
  `fetch()`, `WebAssembly.instantiateStreaming` (the handler answers with
  `application/wasm`) and IndexedDB all behave exactly as on the site. The server also sets
  the cross-origin-isolation headers (COOP/COEP), so the engine's worker threads get
  SharedArrayBuffer and render multithreaded. An `app://` scheme handler stays registered
  as a fallback.
- Exports and saved projects (the engine's `<a download>` clicks) are caught by
  `WKDownloadDelegate` and handed to the iOS share sheet, so renders land in the Files app.

## Build the .ipa

GitHub Actions does it on every push to `main` (and from the Actions tab via
"Build IPA ▸ Run workflow"): the unsigned `EffectCraftMod.ipa` is uploaded as an
artifact and attached to a release (`ipa-<run number>`). Grab it from the
Actions run or the Releases page.

## New repository (optional)

The workflow lives in this repository and builds on every push — no new repository
is needed. If you want the iOS app in its own repository, run:

```bash
git clone https://github.com/bloxrantblixrant-crypto/effectcraft-mod effectcraft-ios
cd effectcraft-ios
gh repo create effectcraft-ios --public --source=. --remote=ios-origin --push
```

The clone carries the whole Rust workspace, which the Actions build needs (it compiles
the engine fresh on every push).

## Sideload

- **AltStore / SideStore:** open the .ipa from the Files app or download the release,
  then install with your Apple ID (free 7-day signing, 3-app limit).
- **Sideloadly:** drag the .ipa in, sign with your Apple ID, install.
- The .ipa is unsigned by design — the signing tools sign it with your own identity.
