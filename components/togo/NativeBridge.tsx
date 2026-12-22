import { startAccountSync } from "@/lib/accounts";
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { isNativeApp, nativePlatform } from "@/lib/native";

/**
 * Glue for the iOS/Android app (renders nothing on the web):
 * - registers the device for push notifications once someone is signed in, and opens the right screen on tap;
 * - Android back button goes back in history (or leaves the app from the first screen);
 * - links to other sites open in the in-app browser instead of replacing TOGO in the web view.
 */
export function NativeBridge() {
  const navigate = useNavigate();

  // Keeps the sessions of every account opened on this device, to switch between them (lib/accounts.ts).
  useEffect(() => startAccountSync(), []);

  useEffect(() => {
    if (!isNativeApp()) return;
    const cleanups: (() => void)[] = [];
    let registered = false;

    (async () => {
      const [{ PushNotifications }, { App }, { Browser }, { StatusBar, Style }] = await Promise.all([
        import("@capacitor/push-notifications"),
        import("@capacitor/app"),
        import("@capacitor/browser"),
        import("@capacitor/status-bar"),
      ]);

      StatusBar.setStyle({ style: Style.Light }).catch(() => {});

      // ── Push ──
      const reg = await PushNotifications.addListener("registration", ({ value }) => {
        const platform = nativePlatform();
        if (platform === "web") return;
        supabase.rpc("register_push_token", { p_token: value, p_platform: platform }).then(({ error }) => {
          if (error) console.warn("[push] no se pudo guardar el token", error.message);
        });
      });
      const tap = await PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
        const url = (notification.data as { url?: string } | undefined)?.url;
        if (url && url.startsWith("/")) navigate({ to: url as never });
      });
      cleanups.push(() => reg.remove(), () => tap.remove());

      const registerPush = async () => {
        if (registered) return;
        let perm = await PushNotifications.checkPermissions();
        if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await PushNotifications.requestPermissions();
        if (perm.receive !== "granted") return;
        registered = true;
        await PushNotifications.register();
      };
      const { data: { session } } = await supabase.auth.getSession();
      if (session) registerPush();
      const { data: sub } = supabase.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN") registerPush();
        if (event === "SIGNED_OUT") registered = false;
      });
      cleanups.push(() => sub.subscription.unsubscribe());

      // ── Android back button ──
      const back = await App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack) window.history.back();
        else App.exitApp();
      });
      cleanups.push(() => back.remove());

      // ── External links → in-app browser ──
      const onClick = (e: MouseEvent) => {
        const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
        if (!a) return;
        const href = a.href;
        if (href.startsWith("mailto:") || href.startsWith("tel:")) return;
        try {
          const u = new URL(href);
          if (u.origin !== window.location.origin && (u.protocol === "https:" || u.protocol === "http:")) {
            e.preventDefault();
            Browser.open({ url: href });
          }
        } catch {
          /* not a URL */
        }
      };
      document.addEventListener("click", onClick, true);
      cleanups.push(() => document.removeEventListener("click", onClick, true));
    })();

    return () => cleanups.forEach((c) => c());
  }, [navigate]);

  return null;
}
