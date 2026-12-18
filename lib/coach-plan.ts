import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

/**
 * Whether a coach is on a paid plan. The free plan (up to 3 athletes) leaves out two things:
 * dictating to Toguito by voice and adding their own videos to the exercise library.
 *
 * Paid means any of:
 *   - an active TOGO subscription;
 *   - coaching for a gym or club (the institution's plan covers them) and having no independent athletes of their own;
 *   - being a TOGO admin;
 *   - free access given by a TOGO admin (/admin, table coach_grants).
 * `db` is the browser client by default; the server passes its admin client.
 */
export async function coachHasPaidPlan(coachId: string, db: SupabaseClient = supabase): Promise<boolean> {
  const [{ data: sub }, { data: profile }, { count: links }, { count: ownAthletes }] = await Promise.all([
    db.from("coach_subscriptions").select("status").eq("coach_id", coachId).maybeSingle(),
    db.from("profiles").select("is_admin").eq("id", coachId).maybeSingle(),
    db.from("institution_coaches").select("id", { count: "exact", head: true }).eq("auth_user_id", coachId).eq("status", "active"),
    db.from("athletes").select("id", { count: "exact", head: true }).eq("coach_id", coachId).is("institution_id", null),
  ]);
  if (sub?.["status"] === "active") return true;
  if (profile?.["is_admin"]) return true;
  if (await coachIsPaid(coachId, db)) return true;
  return (links ?? 0) > 0 && (ownAthletes ?? 0) === 0;
}

/**
 * Active subscription, admin or free access in force (database function coach_is_paid, migration 0078). This is
 * what lifts the free plan's 3-athlete limit. Falls back to the subscription alone if the function isn't there yet.
 */
export async function coachIsPaid(coachId: string, db: SupabaseClient = supabase): Promise<boolean> {
  const { data, error } = await db.rpc("coach_is_paid", { p_coach: coachId });
  if (!error) return data === true;
  const { data: sub } = await db.from("coach_subscriptions").select("status").eq("coach_id", coachId).maybeSingle();
  return sub?.["status"] === "active";
}

let cache: { coachId: string; paid: boolean } | null = null;

/** Same as coachHasPaidPlan for the logged-in coach. `paid` stays false while loading. */
export function useCoachPlan(): { paid: boolean; loading: boolean } {
  const [state, setState] = useState(cache ? { paid: cache.paid, loading: false } : { paid: false, loading: true });
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id;
      if (!uid) { if (alive) setState({ paid: false, loading: false }); return; }
      if (cache?.coachId === uid) { if (alive) setState({ paid: cache.paid, loading: false }); return; }
      const paid = await coachHasPaidPlan(uid).catch(() => false);
      cache = { coachId: uid, paid };
      if (alive) setState({ paid, loading: false });
    });
    return () => { alive = false; };
  }, []);
  return state;
}
