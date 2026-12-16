import UIKit
import WebKit
import Capacitor

/// The app's web view screen; registers TOGO's own native plugins (they live in this target, not in npm packages).
class MainViewController: CAPBridgeViewController {
    /// Capacitor makes the web view the screen's root view, so it runs under the status bar and every
    /// screen's top bar (and its back button) ended up under the clock, where taps don't reach it.
    /// Here the web view goes inside a plain white view and starts right below the status bar.
    /// (Capacitor's loadView is final, so the swap happens here, before the screen is put in the window.)
    override open func viewDidLoad() {
        super.viewDidLoad()
        guard let web = view, web is WKWebView else { return }
        let container = UIView(frame: web.frame)
        container.backgroundColor = .white
        web.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: container.safeAreaLayoutGuide.topAnchor),
            web.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: container.bottomAnchor),
        ])
        view = container
    }

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ToguitoVoicePlugin())
        // Swipe from the left edge goes back on every screen, like any iPhone app.
        webView?.allowsBackForwardNavigationGestures = true
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .darkContent }
}
