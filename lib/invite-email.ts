import { createServerFn } from "@tanstack/react-start";
import { APP, inviteHtml, type InviteCtx as Ctx } from "@/lib/invite-email-template";

/**
 * TOGO's own invitation email, sent from togo.training@gmail.com: "your coach / club / gym invited you", with the
 * steps to join and one button. Replaces Supabase's generic sign-in mail for invitations.
 *
 * Needs GMAIL_APP_PASSWORD (a Google "app password" of togo.training@gmail.com; GMAIL_USER overrides the address)
 * on the server. Without it nothing is sent and the caller falls back to what it did before.
 */
export type InviteKind = "athlete" | "player" | "member" | "coach" | "staff";

/** Checks the caller may invite this email for this kind, and works out who's inviting and where the link goes. */
async function contextFor(userId: string, kind: InviteKind, email: string, institutionId: string | null): Promise<Ctx | null> {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const admin = getSupabaseAdmin();
  if (kind === "athlete") {
    const { data: row } = await admin.from("athletes").select("id").eq("coach_id", userId).ilike("email", email).limit(1).maybeSingle();
    if (!row) return null;
    const { data: p } = await admin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
    const name = (p?.["full_name"] as string | null)?.trim() || "Tu coach";
    return { inviter: name, who: `${name}, tu coach,`, place: "coach", role: "atleta", landing: "/ingresar-atleta", magic: true };
  }
  if (!institutionId) return null;
  const { data: inst } = await admin.from("institutions").select("name, mode, owner_id").eq("id", institutionId).maybeSingle();
  if (!inst) return null;
  const [{ data: staff }, { data: trainer }] = await Promise.all([
    admin.from("institution_staff").select("permission").eq("institution_id", institutionId).eq("auth_user_id", userId).eq("status", "active").maybeSingle(),
    admin.from("institution_coaches").select("id").eq("institution_id", institutionId).eq("auth_user_id", userId).eq("status", "active").maybeSingle(),
  ]);
  const owner = inst["owner_id"] === userId;
  const manager = owner || staff?.["permission"] === "full_access" || staff?.["permission"] === "reception";
  const mode = inst["mode"] === "gym" ? "gym" : "club";
  const instName = String(inst["name"] ?? (mode === "gym" ? "Tu gimnasio" : "Tu club"));
  const who = mode === "gym" ? `${instName}, tu gimnasio,` : `${instName}, tu club,`;
  const base = { inviter: instName, who, place: mode } as const;

  if (kind === "member" || kind === "player") {
    if (!manager && !trainer) return null;
    const { data: row } = await admin.from("institution_members").select("id").eq("institution_id", institutionId).ilike("email", email).limit(1).maybeSingle();
    if (!row) return null;
    return mode === "gym"
      ? { ...base, role: "socio", landing: "/ingresar-socio", magic: true }
      : { ...base, role: "jugador", landing: "/ingresar-atleta", magic: true };
  }
  if (!manager) return null;
  if (kind === "coach") {
    const { data: row } = await admin.from("institution_coaches").select("id").eq("institution_id", institutionId).ilike("email", email).limit(1).maybeSingle();
    if (!row) return null;
    return { ...base, role: "entrenador", landing: "/ingresar", magic: false };
  }
  const { data: row } = await admin.from("institution_staff").select("invite_token").eq("institution_id", institutionId).ilike("email", email).limit(1).maybeSingle();
  if (!row?.["invite_token"]) return null;
  return { ...base, role: "staff", landing: `/institucion-invitacion/${row["invite_token"]}`, magic: false, staffToken: String(row["invite_token"]) };
}

/**
 * The button's link. It never expires: it opens "Crear cuenta" with the invited email already filled in, and the
 * account the invitation reserves for that email is finished there (name + password, lib/athlete-invites.ts).
 */
async function joinLink(email: string, ctx: Ctx): Promise<string> {
  const page = `${APP()}${ctx.landing}`;
  if (!ctx.magic) return ctx.landing.startsWith("/ingresar") ? `${page}?invitado=${encodeURIComponent(email)}` : page;
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  // Reserve the account for this email (no password yet); an existing account is left as it is.
  await getSupabaseAdmin().auth.admin.createUser({ email, email_confirm: true }).catch(() => null);
  return `${page}?invitado=${encodeURIComponent(email)}`;
}

/** Sends TOGO's invitation email. `sent: false` when mail isn't configured on the server (the caller falls back). */
export const sendTogoInvite = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; email: string; kind: InviteKind; institutionId?: string | null }) => {
    if (typeof data?.accessToken !== "string" || !data.accessToken) throw new Error("Falta la sesión");
    const email = String(data.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Mail inválido");
    if (!["athlete", "player", "member", "coach", "staff"].includes(data.kind)) throw new Error("Tipo inválido");
    const inst = data.institutionId ?? null;
    if (inst !== null && !/^[0-9a-f-]{36}$/i.test(inst)) throw new Error("Institución inválida");
    return { accessToken: data.accessToken, email, kind: data.kind, institutionId: inst };
  })
  .handler(async ({ data }): Promise<{ sent: boolean }> => {
    const pass = process.env["GMAIL_APP_PASSWORD"];
    if (!pass) return { sent: false };
    const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
    const { data: u } = await getSupabaseAdmin().auth.getUser(data.accessToken);
    if (!u?.user) throw new Error("Tu sesión venció. Volvé a ingresar.");
    const ctx = await contextFor(u.user.id, data.kind, data.email, data.institutionId);
    if (!ctx) throw new Error("No podés invitar a ese mail.");
    const link = await joinLink(data.email, ctx);
    const { subject, html, text } = inviteHtml(data.email, ctx, link);
    const user = process.env["GMAIL_USER"] || "togo.training@gmail.com";
    const nodemailer = (await import("nodemailer")).default;
    const transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
    await transport.sendMail({ from: `"TOGO" <${user}>`, to: data.email, subject, html, text });
    return { sent: true };
  });

/** Browser side: sends the TOGO invitation; resolves false when it couldn't (mail not configured). */
export async function sendInvite(kind: InviteKind, email: string, institutionId: string | null = null): Promise<boolean> {
  const { supabase } = await import("@/lib/supabase");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return false;
  const res = await sendTogoInvite({ data: { accessToken: session.access_token, email, kind, institutionId } });
  return res.sent;
}
