import { createServerFn } from "@tanstack/react-start";

/**
 * "Eliminar cuenta" for every kind of account (App Store rule 5.1.1(v): deletion must be possible from inside the app,
 * not by writing to support). Runs on the server with the caller's own session token, so nobody can delete someone
 * else's account. First stops any TOGO subscription so Mercado Pago doesn't keep charging, then deletes the login;
 * the database removes everything that belongs to it (profile, athletes, programs, teams, institution) in cascade.
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string }) => {
    if (typeof data?.accessToken !== "string" || !data.accessToken) throw new Error("Falta la sesión");
    return { accessToken: data.accessToken };
  })
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
    const admin = getSupabaseAdmin();
    const { data: who, error: authErr } = await admin.auth.getUser(data.accessToken);
    const user = who?.user;
    if (authErr || !user) return { ok: false, error: "Tu sesión venció. Volvé a ingresar y probá de nuevo." };

    // 1. Stop recurring charges (coach plan and, for a club/gym owner, the institution plan).
    const preapprovalIds: { table: "coach_subscriptions" | "institution_subscriptions"; key: string; value: string; id: string }[] = [];
    const { data: coachSub } = await admin.from("coach_subscriptions").select("mp_preapproval_id, status").eq("coach_id", user.id).maybeSingle();
    if (coachSub?.["mp_preapproval_id"] && coachSub["status"] !== "canceled") {
      preapprovalIds.push({ table: "coach_subscriptions", key: "coach_id", value: user.id, id: coachSub["mp_preapproval_id"] as string });
    }
    const { data: inst } = await admin.from("institutions").select("id").eq("owner_id", user.id).maybeSingle();
    if (inst?.["id"]) {
      const { data: instSub } = await admin.from("institution_subscriptions").select("mp_preapproval_id, status").eq("institution_id", inst["id"]).maybeSingle();
      if (instSub?.["mp_preapproval_id"] && instSub["status"] !== "canceled") {
        preapprovalIds.push({ table: "institution_subscriptions", key: "institution_id", value: inst["id"] as string, id: instSub["mp_preapproval_id"] as string });
      }
    }
    if (preapprovalIds.length) {
      const token = process.env["MERCADOPAGO_ACCESS_TOKEN"];
      if (!token) return { ok: false, error: "No pudimos cancelar tu suscripción. Escribinos a togo.training@gmail.com y la damos de baja." };
      const { MercadoPagoConfig, PreApproval } = await import("mercadopago");
      const preapproval = new PreApproval(new MercadoPagoConfig({ accessToken: token }));
      for (const p of preapprovalIds) {
        try {
          await preapproval.update({ id: p.id, body: { status: "cancelled" } });
          await admin.from(p.table).update({ status: "canceled", canceled_at: new Date().toISOString() }).eq(p.key, p.value);
        } catch (e) {
          console.error("[delete-account] cancel subscription", e);
          return { ok: false, error: "No pudimos cancelar tu suscripción de Mercado Pago, así que no borramos la cuenta. Probá de nuevo en un rato." };
        }
      }
    }

    // 2. The athlete rows this login is linked to (each coach keeps their own row for this person).
    await admin.from("athletes").delete().eq("auth_user_id", user.id);

    // 3. The login itself; everything else hangs from it and goes in cascade.
    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    if (delErr) {
      console.error("[delete-account] deleteUser", delErr.message);
      return { ok: false, error: "No pudimos terminar de borrar tu cuenta. Escribinos a togo.training@gmail.com y lo hacemos al instante." };
    }
    return { ok: true };
  });

/** Calls deleteMyAccount with the current session and signs out locally. Throws with a message to show. */
export async function deleteCurrentAccount(): Promise<void> {
  const { supabase } = await import("@/lib/supabase");
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Tu sesión venció. Volvé a ingresar y probá de nuevo.");
  const res = await deleteMyAccount({ data: { accessToken: session.access_token } });
  if (!res.ok) throw new Error(res.error);
  await supabase.auth.signOut().catch(() => {});
}
