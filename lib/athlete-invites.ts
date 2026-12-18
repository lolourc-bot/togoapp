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
