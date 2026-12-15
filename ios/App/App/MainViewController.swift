import UIKit
import Capacitor

/// The app's web view screen; registers TOGO's own native plugins (they live in this target, not in npm packages).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ToguitoVoicePlugin())
    }
}
