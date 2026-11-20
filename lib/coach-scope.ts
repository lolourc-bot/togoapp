import { supabase } from "@/lib/supabase";

/**
 * "Mis atletas" for the coach app. A coach works with their own athletes (coach_id = them) and, if they coach at a
 * gym/club, with the institution's athletes they're in charge of (their teams / assigned members). The database
 * (RLS, migration 0050) decides which institution athletes each one can see, so here we only ask for "mine or
 * institution ones" and leave out the row of the user themself if they're also an athlete somewhere.
 */
export function myAthletesQuery(coachId: string, columns: string) {
  return supabase
    .from("athletes")
    // Typed as "*" so callers get plain rows (the client has no generated schema types).
    .select(columns as "*")
    .or(`coach_id.eq.${coachId},institution_id.not.is.null`)
    .or(`auth_user_id.is.null,auth_user_id.neq.${coachId}`);
}

export async function fetchMyAthleteIds(coachId: string): Promise<string[]> {
  const { data } = await myAthletesQuery(coachId, "id");
  return ((data ?? []) as unknown as { id: string }[]).map((a) => a.id);
}

/** Teams the coach can work with: their own, plus the club teams they're on staff of. */
export function myTeamsQuery(coachId: string, columns: string) {
  return supabase.from("teams").select(columns as "*").or(`coach_id.eq.${coachId},institution_team_id.not.is.null`);
}

/** Links this login to the gym/club coach record with the same email, if any (no-op otherwise). */
export async function claimInstitutionCoach() {
  try {
    await supabase.rpc("claim_institution_coach");
  } catch {
    /* migration pending or offline: nothing to link */
  }
}
