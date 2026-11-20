import { supabase } from "@/lib/supabase";

export type InstitutionTeam = {
  id: string;
  name: string;
  category: string | null;
  /** Kept for older screens: the first coach in charge. */
  coachId: string | null;
  /** Everyone in charge of the team (coaches and PF). */
  staffIds: string[];
  /** Their names, for display ("Ana, Juan"). */
  coachName: string | null;
};

type Row = { id: string; name: string; category: string | null; coach_id: string | null };

/**
 * Teams with their staff. A team can have several coaches/PF and a coach several teams (institution_team_staff,
 * migration 0050); before that migration only `coach_id` exists, so it falls back to it.
 */
export async function fetchInstitutionTeams(institutionId: string): Promise<InstitutionTeam[]> {
  const { data, error } = await supabase
    .from("institution_teams")
    .select("id, name, category, coach_id")
    .eq("institution_id", institutionId)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  const rows = data as Row[];
  const ids = rows.map((r) => r.id);
  const [{ data: staff, error: staffErr }, { data: coaches }] = await Promise.all([
    ids.length ? supabase.from("institution_team_staff").select("team_id, coach_id").in("team_id", ids) : Promise.resolve({ data: [], error: null }),
    supabase.from("institution_coaches").select("id, full_name").eq("institution_id", institutionId),
  ]);
  const nameById = new Map(((coaches ?? []) as { id: string; full_name: string }[]).map((c) => [c.id, c.full_name]));
  const staffByTeam = new Map<string, string[]>();
  if (!staffErr) {
    for (const r of (staff ?? []) as { team_id: string; coach_id: string }[]) {
      staffByTeam.set(r.team_id, [...(staffByTeam.get(r.team_id) ?? []), r.coach_id]);
    }
  }
  return rows.map((r) => {
    const staffIds = staffErr ? (r.coach_id ? [r.coach_id] : []) : (staffByTeam.get(r.id) ?? []);
    const names = staffIds.map((id) => nameById.get(id)).filter(Boolean);
    return { id: r.id, name: r.name, category: r.category, coachId: staffIds[0] ?? null, staffIds, coachName: names.length ? names.join(", ") : null };
  });
}

/** Replaces who's in charge of a team. */
export async function setInstitutionTeamStaff(teamId: string, coachIds: string[]) {
  const { error: delErr } = await supabase.from("institution_team_staff").delete().eq("team_id", teamId);
  if (delErr) throw delErr;
  if (coachIds.length) {
    const { error } = await supabase.from("institution_team_staff").insert(coachIds.map((coachId) => ({ team_id: teamId, coach_id: coachId })));
    if (error) throw error;
  }
  await supabase.from("institution_teams").update({ coach_id: coachIds[0] ?? null }).eq("id", teamId);
}

export async function createInstitutionTeam(
  institutionId: string,
  input: { name: string; category: string | null; staffIds: string[] },
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("institution_teams")
    .insert({ institution_id: institutionId, name: input.name, category: input.category, coach_id: input.staffIds[0] ?? null })
    .select("id")
    .single();
  if (error) throw error;
  await setInstitutionTeamStaff(data.id, input.staffIds);
  return { id: data.id };
}

export async function updateInstitutionTeam(id: string, patch: { name: string; category: string | null; staffIds?: string[] }) {
  const { error } = await supabase.from("institution_teams").update({ name: patch.name, category: patch.category }).eq("id", id);
  if (error) throw error;
  if (patch.staffIds) await setInstitutionTeamStaff(id, patch.staffIds);
}

export async function deleteInstitutionTeam(id: string) {
  const { error } = await supabase.from("institution_teams").delete().eq("id", id);
  if (error) throw error;
}
