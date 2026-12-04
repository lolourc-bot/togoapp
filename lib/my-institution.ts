import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

/** A gym or club the signed-in person belongs to as a member/player. */
export type MyMembership = {
  memberId: string;
  institutionName: string;
  mode: "club" | "gym";
  plan: string | null;
  /** Club only: the squad the player is in. */
  teamName: string | null;
};

type MemberRow = { id: string; plan: string | null; institutions: { name: string; mode: string } | null };

export async function fetchMyMemberships(): Promise<MyMembership[]> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user.id;
  if (!uid) return [];
  const { data } = await supabase
    .from("institution_members")
    .select("id, plan, institutions(name, mode)")
    .eq("auth_user_id", uid);
  const rows = (data ?? []) as unknown as MemberRow[];
  if (!rows.length) return [];

  // Players can't read institution_teams, but their mirrored athlete row is in the coach-side team.
  const teamByMember = new Map<string, string>();
  const clubIds = rows.filter((r) => r.institutions?.mode === "club").map((r) => r.id);
  if (clubIds.length) {
    const { data: athletes } = await supabase.from("athletes").select("id, institution_member_id").in("institution_member_id", clubIds);
    const memberOf = new Map(((athletes ?? []) as { id: string; institution_member_id: string }[]).map((a) => [a.id, a.institution_member_id]));
    if (memberOf.size) {
      const { data: tm } = await supabase.from("team_members").select("athlete_id, teams(name)").in("athlete_id", [...memberOf.keys()]);
      for (const t of (tm ?? []) as unknown as { athlete_id: string; teams: { name: string } | null }[]) {
        const m = memberOf.get(t.athlete_id);
        if (m && t.teams?.name && !teamByMember.has(m)) teamByMember.set(m, t.teams.name);
      }
    }
  }

  return rows.map((r) => ({
    memberId: r.id,
    institutionName: r.institutions?.name ?? (r.institutions?.mode === "club" ? "Tu club" : "Tu gimnasio"),
    mode: r.institutions?.mode === "club" ? "club" : "gym",
    plan: r.plan,
    teamName: teamByMember.get(r.id) ?? null,
  }));
}

/** null while loading. */
export function useMyMemberships(): MyMembership[] | null {
  const [list, setList] = useState<MyMembership[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchMyMemberships().then((l) => { if (!cancelled) setList(l); }).catch(() => { if (!cancelled) setList([]); });
    return () => { cancelled = true; };
  }, []);
  return list;
}
