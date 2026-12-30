import { createMiddleware } from "@tanstack/react-start";

/**
 * Who is calling a server function. `withSession` sends the browser's Supabase session with every call and the
 * server checks it, so a function never trusts a coachId / institutionId / userId typed in the browser: it checks
 * that the signed-in user owns it (or is a TOGO admin) with the helpers below.
 */
export const withSession = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase.auth.getSession();
    return next({ sendContext: { accessToken: data.session?.access_token ?? "" } });
  })
  .server(async ({ next, context }) => {
    const token = (context as { accessToken?: unknown }).accessToken;
    if (typeof token !== "string" || !token) throw new Error("Tu sesión venció. Volvé a ingresar.");
    const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
    const { data } = await getSupabaseAdmin().auth.getUser(token);
    if (!data?.user) throw new Error("Tu sesión venció. Volvé a ingresar.");
    return next({ context: { userId: data.user.id } });
  });

const FORBIDDEN = "No tenés permiso para hacer esto.";

async function isTogoAdmin(userId: string): Promise<boolean> {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const { data } = await getSupabaseAdmin().from("profiles").select("is_admin").eq("id", userId).maybeSingle();
  return !!data?.["is_admin"];
}

/** The caller is this coach (or a TOGO admin). */
export async function assertCoach(userId: string, coachId: string): Promise<void> {
  if (userId === coachId) return;
  if (await isTogoAdmin(userId)) return;
  throw new Error(FORBIDDEN);
}

/**
 * The caller can act for this institution. "full": owner or staff with full access (billing, payment accounts,
 * integrations). "member": also any active staff or active institution coach (e.g. a coach who schedules a practice).
 */
export async function assertInstitution(userId: string, institutionId: string, level: "full" | "member"): Promise<void> {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const admin = getSupabaseAdmin();
  const { data: inst } = await admin.from("institutions").select("owner_id").eq("id", institutionId).maybeSingle();
  if (inst && inst["owner_id"] === userId) return;
  const { data: staff } = await admin
    .from("institution_staff")
    .select("permission")
    .eq("institution_id", institutionId)
    .eq("auth_user_id", userId)
    .eq("status", "active");
  if ((staff ?? []).some((s) => level === "member" || s["permission"] === "full_access")) return;
  if (level === "member") {
    const { data: coach } = await admin
      .from("institution_coaches")
      .select("id")
      .eq("institution_id", institutionId)
      .eq("auth_user_id", userId)
      .eq("status", "active")
      .limit(1);
    if (coach?.length) return;
  }
  if (await isTogoAdmin(userId)) return;
  throw new Error(FORBIDDEN);
}

/** The caller owns an institution or has full access to one (or is a TOGO admin). */
export async function assertAnyInstitutionAdmin(userId: string): Promise<void> {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const admin = getSupabaseAdmin();
  const { data: own } = await admin.from("institutions").select("id").eq("owner_id", userId).limit(1);
  if (own?.length) return;
  const { data: staff } = await admin.from("institution_staff").select("id").eq("auth_user_id", userId).eq("status", "active").eq("permission", "full_access").limit(1);
  if (staff?.length) return;
  if (await isTogoAdmin(userId)) return;
  throw new Error(FORBIDDEN);
}

/** The institution's owner id, read on the server (never taken from the browser). */
export async function institutionOwnerId(institutionId: string): Promise<string> {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const { data } = await getSupabaseAdmin().from("institutions").select("owner_id").eq("id", institutionId).maybeSingle();
  if (!data?.["owner_id"]) throw new Error("No se encontró la institución");
  return data["owner_id"] as string;
}

// --- Signed OAuth `state` -------------------------------------------------------------------------------------
// The OAuth callbacks (Mercado Pago, Google, Strava) learn which coach / institution / athlete to connect from
// `state`. Unsigned, anyone could build an authorize link with someone else's id and attach their own account to it.
// Signed with a server-only key and valid for 30 minutes.

const STATE_TTL_MS = 30 * 60 * 1000;

async function hmac(payload: string): Promise<string> {
  const secret = process.env["OAUTH_STATE_SECRET"] || process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Falta la clave para firmar el estado de OAuth");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(`togo-oauth-state:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payload)));
  let bin = "";
  for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** `value` must not contain "." (ids and "coach:<id>" are fine). */
export async function signOAuthState(value: string): Promise<string> {
  const payload = `${value}.${Date.now() + STATE_TTL_MS}`;
  return `${payload}.${await hmac(payload)}`;
}

/** The original value, or null when the state was forged, altered or expired. */
export async function verifyOAuthState(state: string | null): Promise<string | null> {
  if (!state) return null;
  const parts = state.split(".");
  if (parts.length !== 3) return null;
  const [value, exp, sig] = parts as [string, string, string];
  if (!(Number(exp) > Date.now())) return null;
  const expected = await hmac(`${value}.${exp}`);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0 ? value : null;
}
