import { supabase } from "@/lib/supabase";

/** Club matches and minutes (migration 0053): the team's coach loads them, everyone in the team sees the count. */

export type Match = {
  id: string;
  teamId: string;
  date: string;
  kickoff: string | null;
  rival: string;
  competition: string | null;
  venue: "local" | "visitante" | "neutral" | null;
  durationMinutes: number;
  ourScore: number | null;
  rivalScore: number | null;
  notes: string | null;
  /** Division of the category that played (M16 → B), if any. */
  divisionId: string | null;
};

export type MatchPlayer = {
  athleteId: string;
  calledUp: boolean;
  started: boolean;
  minuteIn: number | null;
  minuteOut: number | null;
  minutes: number;
};

export type PlayerStats = { athleteId: string; matches: number; starts: number; minutes: number; lastMatch: string | null };

type MatchRow = {
  id: string; team_id: string; match_date: string; kickoff: string | null; rival: string; competition: string | null;
  venue: Match["venue"]; duration_minutes: number; our_score: number | null; rival_score: number | null; notes: string | null;
  division_id?: string | null;
};
const toMatch = (r: MatchRow): Match => ({
  id: r.id,
  teamId: r.team_id,
  date: r.match_date,
  kickoff: r.kickoff ? r.kickoff.slice(0, 5) : null,
  rival: r.rival,
  competition: r.competition,
  venue: r.venue,
  durationMinutes: r.duration_minutes,
  ourScore: r.our_score,
  rivalScore: r.rival_score,
  notes: r.notes,
  divisionId: r.division_id ?? null,
});

export async function fetchTeamMatches(institutionTeamId: string): Promise<Match[]> {
  const { data, error } = await supabase
    .from("institution_matches")
    .select("*")
    .eq("team_id", institutionTeamId)
    .order("match_date", { ascending: false });
  if (error || !data) return [];
  return (data as MatchRow[]).map(toMatch);
}

export async function fetchMatchPlayers(matchId: string): Promise<MatchPlayer[]> {
  const { data, error } = await supabase.from("institution_match_players").select("*").eq("match_id", matchId);
  if (error || !data) return [];
  return (data as { athlete_id: string; called_up: boolean; started: boolean; minute_in: number | null; minute_out: number | null; minutes: number }[]).map((r) => ({
    athleteId: r.athlete_id,
    calledUp: r.called_up,
    started: r.started,
    minuteIn: r.minute_in,
    minuteOut: r.minute_out,
    minutes: r.minutes,
  }));
}

/**
 * Minutes a player was on the field. Starters play from 0, subs from the minute they came in; they leave at the
 * minute they were subbed out or at the end. Not called up / didn't come in → 0.
 */
export function playedMinutes(p: Pick<MatchPlayer, "calledUp" | "started" | "minuteIn" | "minuteOut">, duration: number): number {
  if (!p.calledUp) return 0;
  const from = p.started ? 0 : p.minuteIn;
  if (from == null) return 0;
  const to = p.minuteOut ?? duration;
  return Math.max(0, Math.min(duration, to) - Math.min(duration, from));
}

export type MatchInput = Omit<Match, "id" | "teamId">;

/** Creates or updates a match and its line-up in one go. */
export async function saveMatch(institutionTeamId: string, matchId: string | null, input: MatchInput, players: MatchPlayer[]): Promise<string> {
  const row = {
    team_id: institutionTeamId,
    match_date: input.date,
    kickoff: input.kickoff || null,
    rival: input.rival,
    competition: input.competition,
    venue: input.venue,
    duration_minutes: input.durationMinutes,
    our_score: input.ourScore,
    rival_score: input.rivalScore,
    notes: input.notes,
    division_id: input.divisionId,
  };
  let id = matchId;
  if (id) {
    const { error } = await supabase.from("institution_matches").update(row).eq("id", id);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from("institution_matches").insert(row).select("id").single();
    if (error) throw error;
    id = data.id as string;
  }
  const { error: delErr } = await supabase.from("institution_match_players").delete().eq("match_id", id);
  if (delErr) throw delErr;
  const rows = players
    .filter((p) => p.calledUp)
    .map((p) => ({
      match_id: id,
      athlete_id: p.athleteId,
      called_up: true,
      started: p.started,
      minute_in: p.started ? null : p.minuteIn,
      minute_out: p.minuteOut,
      minutes: playedMinutes(p, input.durationMinutes),
    }));
  if (rows.length) {
    const { error } = await supabase.from("institution_match_players").insert(rows);
    if (error) throw error;
  }
  return id!;
}

export async function deleteMatch(id: string) {
  const { error } = await supabase.from("institution_matches").delete().eq("id", id);
  if (error) throw error;
}

/** Matches played, starts and minutes per player (optionally since a date). */
export async function fetchPlayerStats(athleteIds: string[], since?: string): Promise<Map<string, PlayerStats>> {
  if (!athleteIds.length) return new Map();
  const { data, error } = await supabase.rpc("athlete_match_stats", { p_athlete_ids: athleteIds, p_since: since ?? null });
  if (error || !Array.isArray(data)) return new Map();
  return new Map(
    (data as { athlete_id: string; matches: number; starts: number; minutes: number; last_match: string | null }[]).map((r) => [
      r.athlete_id,
      { athleteId: r.athlete_id, matches: r.matches, starts: r.starts, minutes: r.minutes, lastMatch: r.last_match },
    ]),
  );
}

export const resultLabel = (m: Pick<Match, "ourScore" | "rivalScore">) =>
  m.ourScore == null || m.rivalScore == null ? null : `${m.ourScore} - ${m.rivalScore}`;

export const resultTone = (m: Pick<Match, "ourScore" | "rivalScore">): "win" | "draw" | "loss" | null =>
  m.ourScore == null || m.rivalScore == null ? null : m.ourScore > m.rivalScore ? "win" : m.ourScore === m.rivalScore ? "draw" : "loss";
