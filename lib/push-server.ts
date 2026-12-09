import { createSign, createPrivateKey, sign as edSign } from "node:crypto";
import { connect } from "node:http2";

/**
 * Server-only push delivery (import it dynamically from a server handler so it never reaches the browser bundle).
 * Android goes through Firebase Cloud Messaging (HTTP v1), iOS straight to Apple (APNs, token auth).
 *
 * Env:
 *   FCM_SERVICE_ACCOUNT  – the Firebase service-account JSON (whole file, one line)
 *   APNS_KEY             – contents of the .p8 key from developer.apple.com (with its BEGIN/END lines)
 *   APNS_KEY_ID, APNS_TEAM_ID
 *   APNS_BUNDLE_ID       – defaults to com.togotraining.app
 *   APNS_SANDBOX=true    – only for builds run from Xcode; TestFlight and App Store use production
 */

export type PushMessage = { title: string; body?: string | null; url?: string };
export type PushResult = { ok: boolean; invalidToken?: boolean };

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

// ── Android (FCM HTTP v1) ──
let fcmToken: { value: string; exp: number } | null = null;

async function fcmAccessToken(sa: { client_email: string; private_key: string }): Promise<string> {
  if (fcmToken && fcmToken.exp > Date.now() + 60_000) return fcmToken.value;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const jwt = `${header}.${claims}.${b64url(signer.sign(sa.private_key))}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!res.ok) throw new Error(`FCM auth ${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  fcmToken = { value: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return json.access_token;
}

async function sendAndroid(token: string, msg: PushMessage): Promise<PushResult> {
  const raw = process.env["FCM_SERVICE_ACCOUNT"];
  if (!raw) return { ok: false };
  const sa = JSON.parse(raw) as { project_id: string; client_email: string; private_key: string };
  const access = await fcmAccessToken(sa);
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: "POST",
    headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.title, body: msg.body ?? "" },
        data: msg.url ? { url: msg.url } : {},
        android: { priority: "high", notification: { sound: "default" } },
      },
    }),
  });
  if (res.ok) return { ok: true };
  const text = await res.text();
  return { ok: false, invalidToken: res.status === 404 || text.includes("UNREGISTERED") || text.includes("INVALID_ARGUMENT") };
}

// ── iOS (APNs) ──
let apnsJwt: { value: string; iat: number } | null = null;

function apnsToken(): string | null {
  const key = process.env["APNS_KEY"];
  const keyId = process.env["APNS_KEY_ID"];
  const teamId = process.env["APNS_TEAM_ID"];
  if (!key || !keyId || !teamId) return null;
  const now = Math.floor(Date.now() / 1000);
  // Apple wants the token refreshed between 20 and 60 minutes.
  if (apnsJwt && now - apnsJwt.iat < 40 * 60) return apnsJwt.value;
  const header = b64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claims = b64url(JSON.stringify({ iss: teamId, iat: now }));
  const pk = createPrivateKey(key.replace(/\\n/g, "\n"));
  const sig = edSign("sha256", Buffer.from(`${header}.${claims}`), { key: pk, dsaEncoding: "ieee-p1363" });
  apnsJwt = { value: `${header}.${claims}.${b64url(sig)}`, iat: now };
  return apnsJwt.value;
}

function sendIos(token: string, msg: PushMessage): Promise<PushResult> {
  const jwt = apnsToken();
  if (!jwt) return Promise.resolve({ ok: false });
  const host = process.env["APNS_SANDBOX"] === "true" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
  const topic = process.env["APNS_BUNDLE_ID"] || "com.togotraining.app";
  const payload = JSON.stringify({ aps: { alert: { title: msg.title, body: msg.body ?? "" }, sound: "default" }, ...(msg.url ? { url: msg.url } : {}) });
  return new Promise((resolve) => {
    const client = connect(host);
    client.on("error", () => resolve({ ok: false }));
    const req = client.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": topic,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "content-type": "application/json",
    });
    let status = 0;
    let body = "";
    req.on("response", (h) => { status = Number(h[":status"]); });
    req.on("data", (c: Buffer) => { body += c.toString(); });
    req.on("end", () => {
      client.close();
      resolve({ ok: status === 200, invalidToken: status === 410 || body.includes("BadDeviceToken") || body.includes("Unregistered") });
    });
    req.on("error", () => { client.close(); resolve({ ok: false }); });
    req.end(payload);
  });
}

export function sendPush(platform: "ios" | "android", token: string, msg: PushMessage): Promise<PushResult> {
  return (platform === "ios" ? sendIos(token, msg) : sendAndroid(token, msg)).catch(() => ({ ok: false }));
}
