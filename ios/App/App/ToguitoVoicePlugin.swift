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

    override public func load() {
        synthesizer.delegate = self
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let lang = call.getString("lang") ?? "es-AR"
        DispatchQueue.main.async {
            // Play-and-record keeps the microphone usable right after; defaultToSpeaker sends the voice to the loud
            // speaker; playback ignores the silent switch like any voice assistant.
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetoothA2DP, .duckOthers])
            try? session.setActive(true)
            self.finishPending()
            self.synthesizer.stopSpeaking(at: .immediate)
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = AVSpeechSynthesisVoice(language: lang) ?? AVSpeechSynthesisVoice(language: "es-ES")
            utterance.rate = AVSpeechUtteranceDefaultSpeechRate
            utterance.volume = 1.0
            self.pending = call
            self.synthesizer.delegate = self
            self.synthesizer.speak(utterance)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.synthesizer.stopSpeaking(at: .immediate)
            self.finishPending()
            call.resolve()
        }
    }

    private func finishPending() {
        pending?.resolve()
        pending = nil
    }

    @objc public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        finishPending()
    }

    @objc public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        finishPending()
    }
}
