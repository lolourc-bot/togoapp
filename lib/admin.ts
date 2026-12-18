import { createServerFn } from "@tanstack/react-start";

/**
 * TOGO admin panel (/admin), for people with profiles.is_admin:
 *  - coaches: give free access (forever or until a date) or a discount on the subscription (table coach_grants);
 *  - exercises: add them to TOGO's public library (exercises with coach_id null) or to one coach's library.
 * Every call checks on the server that the caller is an admin, then works with the service role.
 */

export type CoachGrant = {
  freeForever: boolean;
  freeUntil: string | null; // yyyy-mm-dd
  discountPercent: number;
  discountUntil: string | null;
  note: string;
};

export type AdminCoach = {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  athletes: number;
  subscription: string; // free | active | past_due | canceled | incomplete
  grant: CoachGrant | null;
  createdAt: string | null;
};

export type AdminExercise = {
  id: string;
  name: string;
  pattern: string;
  equipment: string;
  laterality: string;
  description: string;
  videoUrl: string;
};

export type AdminExerciseInput = Omit<AdminExercise, "id">;

const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** The service-role client, after checking that the token belongs to a TOGO admin. */
async function adminFor(token: string) {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const admin = getSupabaseAdmin();
  const { data } = await admin.auth.getUser(token);
  const user = data?.user;
  if (!user) throw new Error("Tu sesión venció. Volvé a ingresar.");
  const { data: p } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!p?.["is_admin"]) throw new Error("Solo para administradores de TOGO.");
  return { admin, userId: user.id };
}

const tokenOnly = (data: { accessToken: string }) => {
  if (typeof data?.accessToken !== "string" || !data.accessToken) throw new Error("Falta la sesión");
  return data;
};

/** Whether a grant gives free access today. */
export function grantIsFree(g: CoachGrant | null, today = new Date().toISOString().slice(0, 10)): boolean {
  return !!g && (g.freeForever || (!!g.freeUntil && g.freeUntil >= today));
}

/** The discount in force today (0 when none or expired). */
export function grantDiscount(g: CoachGrant | null, today = new Date().toISOString().slice(0, 10)): number {
  if (!g || !g.discountPercent) return 0;
  if (g.discountUntil && g.discountUntil < today) return 0;
  return g.discountPercent;
}

type GrantRow = { coach_id: string; free_forever: boolean; free_until: string | null; discount_percent: number; discount_until: string | null; note: string | null };
const rowToGrant = (r: GrantRow): CoachGrant => ({
  freeForever: !!r.free_forever,
  freeUntil: r.free_until,
  discountPercent: r.discount_percent ?? 0,
  discountUntil: r.discount_until,
  note: r.note ?? "",
});

export const adminListCoaches = createServerFn({ method: "POST" })
  .validator(tokenOnly)
  .handler(async ({ data }): Promise<AdminCoach[]> => {
    const { admin } = await adminFor(data.accessToken);
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name, is_admin, created_at")
      .eq("role", "coach")
      .order("created_at", { ascending: false })
      .limit(500);
    const ids = (profiles ?? []).map((p) => p["id"] as string);
    if (ids.length === 0) return [];

    const emails = new Map<string, string>();
    for (let page = 1; page < 50; page++) {
      const { data: list } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      for (const u of list?.users ?? []) if (u.email) emails.set(u.id, u.email);
      if ((list?.users.length ?? 0) < 1000) break;
    }
    const [{ data: subs }, { data: grants }, { data: athletes }] = await Promise.all([
      admin.from("coach_subscriptions").select("coach_id, status").in("coach_id", ids),
      admin.from("coach_grants").select("*").in("coach_id", ids),
      admin.from("athletes").select("coach_id").in("coach_id", ids).eq("status", "active").is("institution_id", null),
    ]);
    const subBy = new Map((subs ?? []).map((s) => [s["coach_id"] as string, s["status"] as string]));
    const grantBy = new Map(((grants ?? []) as GrantRow[]).map((g) => [g.coach_id, rowToGrant(g)]));
    const countBy = new Map<string, number>();
    for (const a of athletes ?? []) countBy.set(a["coach_id"] as string, (countBy.get(a["coach_id"] as string) ?? 0) + 1);

    return (profiles ?? []).map((p) => {
      const id = p["id"] as string;
      const email = emails.get(id) ?? "";
      return {
        id,
        name: (p["full_name"] as string | null)?.trim() || email.split("@")[0] || "Coach",
        email,
        isAdmin: !!p["is_admin"],
        athletes: countBy.get(id) ?? 0,
        subscription: subBy.get(id) ?? "free",
        grant: grantBy.get(id) ?? null,
        createdAt: (p["created_at"] as string | null) ?? null,
      };
    });
  });

export const adminSetGrant = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; coachId: string; grant: CoachGrant | null }) => {
    tokenOnly(data);
    if (!isUuid(data.coachId)) throw new Error("Coach inválido");
    const g = data.grant;
    if (g) {
      const pct = Math.round(Number(g.discountPercent ?? 0));
      if (!(pct >= 0 && pct <= 100)) throw new Error("El descuento va de 0 a 100%");
      if (g.freeUntil !== null && !isDate(g.freeUntil)) throw new Error("Fecha inválida");
      if (g.discountUntil !== null && !isDate(g.discountUntil)) throw new Error("Fecha inválida");
      return { accessToken: data.accessToken, coachId: data.coachId, grant: { ...g, discountPercent: pct, note: String(g.note ?? "").slice(0, 300) } };
    }
    return { accessToken: data.accessToken, coachId: data.coachId, grant: null };
  })
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { admin, userId } = await adminFor(data.accessToken);
    const g = data.grant;
    const empty = !g || (!g.freeForever && !g.freeUntil && !g.discountPercent);
    if (empty) {
      await admin.from("coach_grants").delete().eq("coach_id", data.coachId);
    } else {
      const { error } = await admin.from("coach_grants").upsert({
        coach_id: data.coachId,
        free_forever: g!.freeForever,
        free_until: g!.freeUntil,
        discount_percent: g!.discountPercent,
        discount_until: g!.discountUntil,
        note: g!.note || null,
        granted_by: userId,
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error("No se pudo guardar: " + error.message);
    }
    // A coach already paying through Mercado Pago gets the new price from the next charge.
    const { syncMpAmountFor } = await import("@/lib/billing-mp");
    await syncMpAmountFor(data.coachId).catch((e) => console.error("[admin] mp sync", e));
    return { ok: true };
  });

type ExerciseRow = { id: string; name: string; pattern: string | null; equipment: string | null; laterality: string | null; description: string | null; video_url: string | null };
const rowToExercise = (r: ExerciseRow): AdminExercise => ({
  id: r.id,
  name: r.name,
  pattern: r.pattern ?? "",
  equipment: r.equipment ?? "",
  laterality: r.laterality ?? "",
  description: r.description ?? "",
  videoUrl: r.video_url ?? "",
});

/** Exercises of TOGO's public library (coachId null) or of one coach. */
export const adminListExercises = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; coachId: string | null }) => {
    tokenOnly(data);
    if (data.coachId !== null && !isUuid(data.coachId)) throw new Error("Coach inválido");
    return data;
  })
  .handler(async ({ data }): Promise<AdminExercise[]> => {
    const { admin } = await adminFor(data.accessToken);
    let q = admin.from("exercises").select("id, name, pattern, equipment, laterality, description, video_url");
    q = data.coachId ? q.eq("coach_id", data.coachId) : q.is("coach_id", null);
    const { data: rows } = await q.order("created_at", { ascending: false }).limit(2000);
    return ((rows ?? []) as ExerciseRow[]).map(rowToExercise);
  });

const cleanExercise = (e: AdminExerciseInput) => {
  const name = String(e?.name ?? "").trim().slice(0, 120);
  if (!name) throw new Error("Falta el nombre del ejercicio");
  const s = (v: unknown, n = 120) => String(v ?? "").trim().slice(0, n);
  const video = s(e.videoUrl, 500);
  if (video && !/^https?:\/\//i.test(video)) throw new Error("El link del video tiene que empezar con https://");
  return { name, pattern: s(e.pattern), equipment: s(e.equipment), laterality: s(e.laterality), description: s(e.description, 2000), videoUrl: video };
};

/** Adds or edits an exercise in TOGO's public library (coachId null) or in a coach's library. */
export const adminSaveExercise = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; coachId: string | null; id?: string | null; exercise: AdminExerciseInput }) => {
    tokenOnly(data);
    if (data.coachId !== null && !isUuid(data.coachId)) throw new Error("Coach inválido");
    if (data.id && !isUuid(data.id)) throw new Error("Ejercicio inválido");
    return { accessToken: data.accessToken, coachId: data.coachId, id: data.id ?? null, exercise: cleanExercise(data.exercise) };
  })
  .handler(async ({ data }): Promise<{ id: string }> => {
    const { admin } = await adminFor(data.accessToken);
    const e = data.exercise;
    const row = {
      name: e.name,
      pattern: e.pattern || null,
      equipment: e.equipment || null,
      laterality: e.laterality || null,
      description: e.description || null,
      video_url: e.videoUrl || null,
    };
    if (data.id) {
      let q = admin.from("exercises").update(row).eq("id", data.id);
      q = data.coachId ? q.eq("coach_id", data.coachId) : q.is("coach_id", null);
      const { error } = await q;
      if (error) throw new Error("No se pudo guardar: " + error.message);
      return { id: data.id };
    }
    const { data: ins, error } = await admin
      .from("exercises")
      .insert({ ...row, coach_id: data.coachId, source: data.coachId ? "coach" : "togo" })
      .select("id")
      .single();
    if (error || !ins) throw new Error("No se pudo guardar: " + (error?.message ?? ""));
    return { id: ins["id"] as string };
  });

export const adminDeleteExercise = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; coachId: string | null; id: string }) => {
    tokenOnly(data);
    if (!isUuid(data.id)) throw new Error("Ejercicio inválido");
    if (data.coachId !== null && !isUuid(data.coachId)) throw new Error("Coach inválido");
    return data;
  })
  .handler(async ({ data }): Promise<{ ok: true }> => {
    const { admin } = await adminFor(data.accessToken);
    let q = admin.from("exercises").delete().eq("id", data.id);
    q = data.coachId ? q.eq("coach_id", data.coachId) : q.is("coach_id", null);
    const { error } = await q;
    if (error) throw new Error("No se pudo borrar. Si ya está usado en sesiones, editalo en lugar de borrarlo.");
    return { ok: true };
  });
