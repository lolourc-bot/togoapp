import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { claimInstitutionCoach } from "@/lib/coach-scope";

/**
 * What kind of coach is logged in, to shape their app:
 *   - "independent": their own athletes and business (everything, incl. marketplace and billing);
 *   - "gym": a gym's coach — same tools, but no marketplace or billing (the gym handles that);
 *   - "club_coach": a club's head coach — runs the squad (roster, matches, chat, follow-up), doesn't plan sessions;
 *   - "club_pf": a club's strength & conditioning coach — plans the sessions for their teams.
 * A coach who also has their own independent athletes keeps the full independent app.
 */
export type CoachKind = "independent" | "gym" | "club_coach" | "club_pf";

let cache: { userId: string; kind: CoachKind } | null = null;

async function resolveKind(userId: string): Promise<CoachKind> {
  // First link the login to its gym/club coach record (first sign-in), then look.
  await claimInstitutionCoach();
  const [{ data: links }, { count: ownAthletes }] = await Promise.all([
    supabase.from("institution_coaches").select("role, institutions(mode)").eq("auth_user_id", userId).eq("status", "active"),
    supabase.from("athletes").select("id", { count: "exact", head: true }).eq("coach_id", userId).is("institution_id", null),
  ]);
  const rows = (links ?? []) as unknown as { role: string | null; institutions: { mode: string } | null }[];
  if (!rows.length || (ownAthletes ?? 0) > 0) return "independent";
  const club = rows.filter((r) => r.institutions?.mode === "club");
  if (!club.length) return "gym";
  // Someone who's PF somewhere gets the planning tools.
  return club.some((r) => r.role === "pf") ? "club_pf" : "club_coach";
}

export function useCoachKind(): { kind: CoachKind; loading: boolean } {
  const [state, setState] = useState<{ kind: CoachKind; loading: boolean }>(
    cache ? { kind: cache.kind, loading: false } : { kind: "independent", loading: true },
  );
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id;
      if (!uid) {
        if (alive) setState({ kind: "independent", loading: false });
        return;
      }
      if (cache?.userId === uid) {
        if (alive) setState({ kind: cache.kind, loading: false });
        return;
      }
      const kind = await resolveKind(uid).catch(() => "independent" as const);
      cache = { userId: uid, kind };
      if (alive) setState({ kind, loading: false });
    });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

export const isClubKind = (k: CoachKind) => k === "club_coach" || k === "club_pf";
