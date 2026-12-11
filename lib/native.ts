import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";

/**
 * TOGO's iOS/Android apps are Capacitor shells that load togo-training.com, so the same web code runs inside them.
 * These helpers let screens behave like an app there (no marketing landing, no web-only purchase buttons in the stores' apps).
 */

/** True inside the iOS or Android app, false in any browser (and during SSR). */
export const isNativeApp = (): boolean => typeof window !== "undefined" && Capacitor.isNativePlatform();

export const nativePlatform = (): "ios" | "android" | "web" =>
  typeof window === "undefined" ? "web" : (Capacitor.getPlatform() as "ios" | "android" | "web");

/**
 * App Store rule 3.1.1 and Google Play's payments policy: digital purchases (TOGO plans, marketplace programs) can't
 * be sold inside the apps outside the stores' own billing. People buy them on the web and use them in the app, like
 * Netflix or Spotify. Club/gym fees are physical services, so they're still payable in the app.
 */
export const canBuyDigitalInApp = (): boolean => !isNativeApp();

/**
 * Same checks as a hook, for render code: the server always renders the web version, so reading the platform during
 * render would mismatch on hydration inside the app. This starts as "web" and switches after mount.
 */
export function useNative(): { native: boolean; platform: "ios" | "android" | "web"; canBuyDigital: boolean } {
  const [platform, setPlatform] = useState<"ios" | "android" | "web">("web");
  useEffect(() => setPlatform(nativePlatform()), []);
  return { native: platform !== "web", platform, canBuyDigital: platform === "web" };
}

/**
 * Coaches and clubs/gyms sign up with a role in their account metadata; athletes and members don't. Since the app is a
 * single app, anyone can end up on the athlete or member sign-in screen: this says whether the account belongs on the
 * coach/institution side, so those screens send it to "/" (which routes by role) instead of the athlete home.
 */
export const isCoachOrInstitutionAccount = (meta: Record<string, unknown> | undefined | null): boolean =>
  meta?.["role"] === "coach" || meta?.["role"] === "institution";
