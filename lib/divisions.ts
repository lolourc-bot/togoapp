import { supabase } from "@/lib/supabase";

/** Divisions inside a club team (M16 → A, B, C) — migration 0057. */
export type Division = { id: string; teamId: string; name: string };

export async function fetchDivisions(institutionTeamIds: string[]): Promise<Division[]> {
  if (!institutionTeamIds.length) return [];
  const { data, error } = await supabase
    .from("institution_team_divisions")
    .select("id, team_id, name, sort")
    .in("team_id", institutionTeamIds)
    .order("sort")
    .order("name");
  if (error || !data) return [];
  return (data as { id: string; team_id: string; name: string }[]).map((d) => ({ id: d.id, teamId: d.team_id, name: d.name }));
}

export async function createDivision(teamId: string, name: string, sort: number) {
  const { error } = await supabase.from("institution_team_divisions").insert({ team_id: teamId, name: name.trim(), sort });
  if (error) throw error;
}

export async function renameDivision(id: string, name: string) {
  const { error } = await supabase.from("institution_team_divisions").update({ name: name.trim() }).eq("id", id);
  if (error) throw error;
}

export async function deleteDivision(id: string) {
  const { error } = await supabase.from("institution_team_divisions").delete().eq("id", id);
  if (error) throw error;
}

/** "M16B", "M16 · Reserva": short label for a team + division. */
export const divisionLabel = (teamName: string, division: string | null | undefined) =>
  !division ? teamName : division.length <= 2 ? `${teamName}${division}` : `${teamName} · ${division}`;

/** Which division each athlete is in (via their club member record). */
export async function fetchAthleteDivisions(athleteIds: string[]): Promise<Map<string, string | null>> {
  if (!athleteIds.length) return new Map();
  const { data: athletes } = await supabase.from("athletes").select("id, institution_member_id").in("id", athleteIds);
  const rows = (athletes ?? []) as { id: string; institution_member_id: string | null }[];
  const memberIds = rows.map((r) => r.institution_member_id).filter((x): x is string => Boolean(x));
  const { data: members } = memberIds.length
    ? await supabase.from("institution_members").select("*").in("id", memberIds)
    : { data: [] as { id: string; division_id?: string | null }[] };
  const divOf = new Map(((members ?? []) as { id: string; division_id?: string | null }[]).map((m) => [m.id, m.division_id ?? null]));
  return new Map(rows.map((r) => [r.id, r.institution_member_id ? (divOf.get(r.institution_member_id) ?? null) : null]));
}
