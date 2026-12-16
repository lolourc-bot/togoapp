import { Capacitor, registerPlugin } from "@capacitor/core";
import { isNativeApp } from "@/lib/native";

/**
 * Toguito's voice inside the iPhone app (ios/App/App/ToguitoVoicePlugin.swift): the system voice through the main
 * speaker. Only in the iOS build; elsewhere `nativeVoice()` is null and the browser's own voice is used.
 */
type ToguitoVoicePlugin = {
  speak(options: { text: string; lang?: string; voice?: string }): Promise<void>;
  stop(): Promise<void>;
};

const ToguitoVoice = registerPlugin<ToguitoVoicePlugin>("ToguitoVoice");

export function nativeVoice(): ToguitoVoicePlugin | null {
  // Older app builds (before this plugin) don't have it: they keep the browser's voice.
  if (!isNativeApp() || Capacitor.getPlatform() !== "ios" || !Capacitor.isPluginAvailable("ToguitoVoice")) return null;
  return ToguitoVoice;
}
