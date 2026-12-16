import Foundation
import AVFoundation
import Capacitor

/// Toguito's voice inside the iPhone app: speaks with the system voice through the main speaker (not the earpiece,
/// where audio goes while the microphone is in use) and stops instantly when the coach interrupts.
@objc(ToguitoVoicePlugin)
public class ToguitoVoicePlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "ToguitoVoicePlugin"
    public let jsName = "ToguitoVoice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private let synthesizer = AVSpeechSynthesizer()
    private var pending: CAPPluginCall?
    // The utterance the pending call belongs to: a late "cancelled" from the previous one must not end the new one.
    private var pendingUtterance: AVSpeechUtterance?

    override public func load() {
        synthesizer.delegate = self
        // Speak on the synthesizer's own audio session, not the app's: the web view resets the app's session after
        // using the microphone (to a category the silent switch mutes), which left Toguito silent on real iPhones.
        synthesizer.usesApplicationAudioSession = false
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        NSLog("[ToguitoVoice] speak called: \(text.prefix(30))")
        let lang = call.getString("lang") ?? "es-AR"
        DispatchQueue.main.async {
            self.finishPending()
            self.synthesizer.stopSpeaking(at: .immediate)
            let utterance = AVSpeechUtterance(string: text)
            // The voice the coach picked in "Voz de Toguito" (WebKit's voiceURI is the iPhone voice's identifier).
            let picked = call.getString("voice").flatMap { AVSpeechSynthesisVoice(identifier: $0) }
            utterance.voice = picked ?? AVSpeechSynthesisVoice(language: lang) ?? AVSpeechSynthesisVoice(language: "es-ES")
            utterance.rate = AVSpeechUtteranceDefaultSpeechRate
            utterance.volume = 1.0
            self.pending = call
            self.pendingUtterance = utterance
            self.synthesizer.delegate = self
            self.synthesizer.usesApplicationAudioSession = false
            self.synthesizer.speak(utterance)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        NSLog("[ToguitoVoice] stop called")
        DispatchQueue.main.async {
            self.synthesizer.stopSpeaking(at: .immediate)
            self.finishPending()
            call.resolve()
        }
    }

    private func finishPending() {
        pending?.resolve()
        pending = nil
        pendingUtterance = nil
    }

    @objc public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        NSLog("[ToguitoVoice] didStart \(utterance.speechString.prefix(30))")
    }

    @objc public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        NSLog("[ToguitoVoice] didFinish \(utterance.speechString.prefix(30))")
        if utterance === pendingUtterance { finishPending() }
    }

    @objc public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        NSLog("[ToguitoVoice] didCancel \(utterance.speechString.prefix(30))")
        if utterance === pendingUtterance { finishPending() }
    }
}
