import type { CapacitorConfig } from "@capacitor/cli";

/**
 * TOGO's iOS and Android apps. They load the live site (togo-training.com), so every web deploy updates the apps
 * without a store release; only native changes (plugins, icons, permissions) need a new build.
 * `native-www` is the fallback shown if the site can't load (no connection).
 */
// For testing native changes before they're deployed: CAP_SERVER_URL=http://localhost:8080 npx cap sync
const devUrl = process.env["CAP_SERVER_URL"];

const config: CapacitorConfig = {
  appId: "com.togotraining.app",
  appName: "TOGO",
  webDir: "native-www",
  server: {
    url: devUrl || "https://togo-training.com",
    cleartext: Boolean(devUrl?.startsWith("http://")),
    // Payment and sign-in pages that must stay inside the app's web view.
    allowNavigation: ["togo-training.com", "*.supabase.co"],
    errorPath: "offline.html",
  },
  ios: {
    contentInset: "never",
    limitsNavigationsToAppBoundDomains: false,
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#011726", showSpinner: false },
  },
};

export default config;
