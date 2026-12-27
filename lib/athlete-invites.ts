import { createServerFn } from "@tanstack/react-start";
import { supabase } from "@/lib/supabase";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * Invites the athlete by email: TOGO's own invitation from togo.training@gmail.com (lib/invite-email.ts) when mail is
 * set up on the server; otherwise Supabase's magic-link email that signs them in directly (creates the auth user if needed).
 */
export async function resendAthleteInvite(email: string) {
  const { sendInvite } = await import("@/lib/invite-email");
  if (await sendInvite("athlete", email).catch(() => false)) return;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${window.location.origin}/ingresar-atleta`,
      shouldCreateUser: true,
    },
  });
  if (error) throw error;
}

/** Sends a standard password-reset email for an athlete who already has an account. */
export async function sendAthletePasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/ingresar-atleta`,
  });
  if (error) throw error;
}

/**
 * "Crear cuenta" with an email the coach already invited: finishes that account (name + password) on the spot.
 * Returns false when the email belongs to a real account (already used), so the UI can ask them to log in instead.
 */
export const activateInvitedAccount = createServerFn({ method: "POST" })
  .validator((data: { email: string; password: string; fullName: string }) => data)
  .handler(async ({ data }) => {
    if (data.password.length < 6) throw new Error("La contraseña tiene que tener al menos 6 caracteres");
    const admin = getSupabaseAdmin();
    const { data: userId, error } = await admin.rpc("invited_account_to_activate", { p_email: data.email });
    if (error || !userId) return { activated: false };
    const { error: updErr } = await admin.auth.admin.updateUserById(userId as string, {
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName.trim() },
    });
    if (updErr) throw new Error(updErr.message);
    return { activated: true };
  });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Splits pasted text (commas, semicolons, spaces or new lines) into unique lowercase emails, plus the bits that aren't emails. */
export function parseInviteEmails(text: string): { valid: string[]; invalid: string[] } {
  const parts = text.split(/[\s,;]+/).map((p) => p.trim().replace(/^<|>$/g, "").toLowerCase()).filter(Boolean);
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const p of parts) {
    if (!EMAIL_RE.test(p)) { if (!invalid.includes(p)) invalid.push(p); continue; }
    if (!valid.includes(p)) valid.push(p);
  }
  return { valid, invalid };
}

export interface BulkInviteResult {
  invited: string[];
  /** Added to the list, but the invitation email failed (can be resent from the athlete's menu). */
  mailFailed: string[];
  duplicates: string[];
  /** Left out because the free plan ran out of athlete slots. */
  overLimit: string[];
  failed: string[];
}

/**
 * Invites several athletes by email for this coach: skips the ones already on their list, respects the free-plan limit
 * (the first emails take the free slots, the rest are reported as overLimit) and sends each one the invitation email.
 */
export async function inviteAthletesByEmail(coachId: string, emails: string[], freeMax: number): Promise<BulkInviteResult> {
  const { coachIsPaid } = await import("@/lib/coach-plan");
  const { inviteeName } = await import("@/lib/invitee-name");
  const res: BulkInviteResult = { invited: [], mailFailed: [], duplicates: [], overLimit: [], failed: [] };
  const { data: existing } = await supabase.from("athletes").select("email").eq("coach_id", coachId).not("email", "is", null);
  const taken = new Set(((existing ?? []) as { email: string | null }[]).map((r) => (r.email ?? "").toLowerCase()));
  let todo = emails.filter((e) => { if (taken.has(e)) { res.duplicates.push(e); return false; } return true; });
  if (!todo.length) return res;

  if (!(await coachIsPaid(coachId))) {
    const { data: activeCount } = await supabase.rpc("coach_athlete_count", { target_coach_id: coachId });
    const slots = Math.max(0, freeMax - Number(activeCount ?? 0));
    res.overLimit = todo.slice(slots);
    todo = todo.slice(0, slots);
  }

  for (const email of todo) {
    const { error } = await supabase.from("athletes").insert({ coach_id: coachId, full_name: inviteeName(email), level: "intermedio", email });
    if (error) { res.failed.push(email); continue; }
    try { await resendAthleteInvite(email); res.invited.push(email); } catch { res.mailFailed.push(email); }
  }
  return res;
}

/** One-line summary of a bulk invite for the toast. */
export function bulkInviteSummary(r: BulkInviteResult): { ok: boolean; text: string } {
  const bits: string[] = [];
  if (r.invited.length) bits.push(r.invited.length === 1 ? `Invitación enviada a ${r.invited[0]}` : `${r.invited.length} invitaciones enviadas`);
  if (r.mailFailed.length) bits.push(`${r.mailFailed.length} quedaron agregados pero no salió el mail (reenvialo desde el menú del atleta)`);
  if (r.duplicates.length) bits.push(r.duplicates.length === 1 ? `${r.duplicates[0]} ya estaba invitado` : `${r.duplicates.length} ya estaban invitados`);
  if (r.overLimit.length) bits.push(`${r.overLimit.length} no entran en el plan gratis (3 atletas)`);
  if (r.failed.length) bits.push(`${r.failed.length} no se pudieron agregar`);
  return { ok: r.invited.length + r.mailFailed.length > 0 && !r.failed.length && !r.overLimit.length, text: bits.join(" · ") || "No había mails nuevos para invitar" };
}
