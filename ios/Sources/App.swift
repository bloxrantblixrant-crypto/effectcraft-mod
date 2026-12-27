import SwiftUI

@main
struct EffectCraftModApp: App {
    var body: some Scene {
        WindowGroup {
            WebView()
                .ignoresSafeArea(.keyboard)
                .background(Color.black.ignoresSafeArea())
                .statusBarHidden()
        }
    }
}
