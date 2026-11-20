import { sessionTitle } from "./session-title";
import { supabase } from "@/lib/supabase";
import type { DaySession, CalEx, FieldData } from "@/components/togo/AthleteSessionCard";
import type { CircuitConfig } from "@/components/togo/CircuitModal";

export type TeamDaySession = DaySession & { memberSessionIds: string[] };

type Row = {
  id: string;
  date: string;
  name: string;
  status: DaySession["status"];
  minutes: number | null;
  items: CalEx[] | null;
  circuits: CircuitConfig[] | null;
  field: FieldData | null;
  team_session_group_id: string;
};

const COLUMNS = "id, athlete_id, date, name, status, minutes, items, circuits, field, team_session_group_id";

function cellKey(teamId: string, date: string) {
  return `${teamId}|${date}`;
}

export async function fetchTeamSessions(teamId: string): Promise<Record<string, TeamDaySession[]>> {
  const { data, error } = await supabase
    .from("athlete_sessions")
    .select(COLUMNS)
    .eq("team_id", teamId)
    .order("date", { ascending: true });
  if (error || !data) return {};

  const groups = new Map<string, { date: string; rows: Row[] }>();
  for (const row of data as Row[]) {
    const g = groups.get(row.team_session_group_id) ?? { date: row.date, rows: [] };
    g.rows.push(row);
    groups.set(row.team_session_group_id, g);
  }

  const out: Record<string, TeamDaySession[]> = {};
  for (const [groupId, g] of groups) {
    const first = g.rows[0]!;
    const session: TeamDaySession = {
      id: groupId,
      name: first.name,
      status: first.status,
      minutes: first.minutes ?? 0,
      items: first.items ?? [],
      circuits: first.circuits ?? [],
      ...(first.field ? { field: first.field } : {}),
      memberSessionIds: g.rows.map((r) => r.id),
    };
    const key = cellKey(teamId, g.date);
    (out[key] ??= []).push(session);
  }
  return out;
}

export async function addTeamSession(
  coachId: string,
  teamId: string,
  memberIds: string[],
  dateKey: string,
  session: { name: string; minutes: number; items: CalEx[]; circuits: CircuitConfig[]; field?: FieldData },
  groupId: string = crypto.randomUUID(),
): Promise<TeamDaySession> {
  const rows = memberIds.map((athleteId) => ({
    coach_id: coachId,
    athlete_id: athleteId,
    team_id: teamId,
    team_session_group_id: groupId,
    date: dateKey,
    name: session.name,
    status: "draft" as const,
    minutes: session.minutes,
    is_field: !!session.field,
    items: session.items,
    circuits: session.circuits,
    field: session.field ?? null,
  }));
  const { data, error } = await supabase.from("athlete_sessions").insert(rows).select("id");
  if (error) throw error;
  return {
    id: groupId,
    name: session.name,
    status: "draft",
    minutes: session.minutes,
    items: session.items,
    circuits: session.circuits,
    ...(session.field ? { field: session.field } : {}),
    memberSessionIds: (data ?? []).map((r) => r.id as string),
  };
}

export async function patchTeamSessionGroup(
  groupId: string,
  patch: Partial<{ name: string; status: DaySession["status"]; minutes: number; items: CalEx[]; circuits: CircuitConfig[]; field: FieldData | null }>,
) {
  const { error } = await supabase
    .from("athlete_sessions")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("team_session_group_id", groupId);
  if (error) throw error;
}

export async function deleteTeamSessionGroup(groupId: string) {
  const { error } = await supabase.from("athlete_sessions").delete().eq("team_session_group_id", groupId);
  if (error) throw error;
}

export async function duplicateTeamSessionGroup(
  coachId: string,
  teamId: string,
  memberIds: string[],
  group: TeamDaySession,
  newDateKey: string,
  groupId: string = crypto.randomUUID(),
): Promise<TeamDaySession> {
  return addTeamSession(
    coachId,
    teamId,
    memberIds,
    newDateKey,
    {
      name: group.name,
      minutes: group.minutes,
      items: group.items,
      circuits: group.circuits,
      ...(group.field ? { field: group.field } : {}),
    },
    groupId,
  );
}

export async function publishTeamSessionsInRange(teamId: string, fromDate: string, toDate: string) {
  const { error } = await supabase
    .from("athlete_sessions")
    .update({ status: "published" })
    .eq("team_id", teamId)
    .gte("date", fromDate)
    .lte("date", toDate)
    .eq("status", "draft");
  if (error) throw error;
}

export type TeamActivity = { athleteName: string; sessionName: string; completedAt: string };

export async function fetchRecentTeamActivity(
  teamId: string,
  memberNames: Map<string, string>,
): Promise<TeamActivity[]> {
  const { data: sessions } = await supabase.from("athlete_sessions").select("id, athlete_id, name").eq("team_id", teamId);
  if (!sessions || sessions.length === 0) return [];
  const sessionMap = new Map(sessions.map((s) => [s.id as string, s]));
  const { data: completions } = await supabase
    .from("session_completions")
    .select("session_id, completed_at")
    .in("session_id", sessions.map((s) => s.id))
    .order("completed_at", { ascending: false })
    .limit(10);
  if (!completions) return [];
  return completions.map((c) => {
    const s = sessionMap.get(c.session_id as string);
    return {
      athleteName: s ? memberNames.get(s.athlete_id as string) ?? "Atleta" : "Atleta",
      sessionName: sessionTitle(s),
      completedAt: c.completed_at as string,
    };
  });
}

export async function fetchTeamSessionGroup(groupId: string): Promise<(TeamDaySession & { date: string; athleteIds: string[] }) | null> {
  const { data, error } = await supabase.from("athlete_sessions").select(COLUMNS).eq("team_session_group_id", groupId);
  if (error || !data || data.length === 0) return null;
  const rows = data as Row[];
  const first = rows[0]!;
  return {
    id: groupId,
    name: first.name,
    status: first.status,
    minutes: first.minutes ?? 0,
    items: first.items ?? [],
    circuits: first.circuits ?? [],
    ...(first.field ? { field: first.field } : {}),
    memberSessionIds: rows.map((r) => r.id),
    athleteIds: rows.map((r) => (r as unknown as { athlete_id: string }).athlete_id),
    date: first.date,
  };
}

/**
 * Changes who gets a team session: adds a copy for newly picked players and removes it from the ones left out
 * (the PF can publish several routines for the same team, each for some players).
 */
export async function setTeamSessionRecipients(
  coachId: string,
  teamId: string,
  groupId: string,
  athleteIds: string[],
  session: { date: string; name: string; status: DaySession["status"]; minutes: number; items: CalEx[]; circuits: CircuitConfig[] },
) {
  const { data, error } = await supabase.from("athlete_sessions").select("athlete_id").eq("team_session_group_id", groupId);
  if (error) throw error;
  const current = new Set(((data ?? []) as { athlete_id: string }[]).map((r) => r.athlete_id));
  const wanted = new Set(athleteIds);
  const toRemove = [...current].filter((id) => !wanted.has(id));
  const toAdd = athleteIds.filter((id) => !current.has(id));
  if (toRemove.length) {
    const { error: delErr } = await supabase.from("athlete_sessions").delete().eq("team_session_group_id", groupId).in("athlete_id", toRemove);
    if (delErr) throw delErr;
  }
  if (toAdd.length) {
    const { error: insErr } = await supabase.from("athlete_sessions").insert(
      toAdd.map((athleteId) => ({
        coach_id: coachId,
        athlete_id: athleteId,
        team_id: teamId,
        team_session_group_id: groupId,
        date: session.date,
        name: session.name,
        status: session.status,
        minutes: session.minutes,
        is_field: false,
        items: session.items,
        circuits: session.circuits,
        field: null,
      })),
    );
    if (insErr) throw insErr;
  }
}

/** Team members with their club position (for "who sees this session"). */
export async function fetchTeamPlayers(teamId: string): Promise<{ id: string; name: string; position: string | null; division: string | null }[]> {
  const { data } = await supabase.from("team_members").select("athlete_id, athletes(full_name, institution_member_id)").eq("team_id", teamId);
  const rows = (data ?? []) as unknown as { athlete_id: string; athletes: { full_name: string; institution_member_id: string | null } | null }[];
  const memberIds = rows.map((r) => r.athletes?.institution_member_id).filter((x): x is string => Boolean(x));
  const { data: members } = memberIds.length
    ? await supabase.from("institution_members").select("*").in("id", memberIds)
    : { data: [] as { id: string; position?: string | null }[] };
  const mrows = (members ?? []) as { id: string; position?: string | null; division_id?: string | null }[];
  const posOf = new Map(mrows.map((m) => [m.id, m.position ?? null]));
  const divIds = [...new Set(mrows.map((m) => m.division_id).filter((x): x is string => Boolean(x)))];
  const { data: divs } = divIds.length
    ? await supabase.from("institution_team_divisions").select("id, name").in("id", divIds)
    : { data: [] as { id: string; name: string }[] };
  const divName = new Map(((divs ?? []) as { id: string; name: string }[]).map((d) => [d.id, d.name]));
  const divOf = new Map(mrows.map((m) => [m.id, m.division_id ? (divName.get(m.division_id) ?? null) : null]));
  return rows
    .map((r) => {
      const mid = r.athletes?.institution_member_id ?? null;
      return { id: r.athlete_id, name: r.athletes?.full_name ?? "Jugador", position: mid ? (posOf.get(mid) ?? null) : null, division: mid ? (divOf.get(mid) ?? null) : null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const TEAM_RANK: Record<DaySession["status"], number> = { draft: 0, published: 1, done: 2 };

/** Real status per day (best of that day's sessions) for the Mon–Sun week containing `anchorDate`. */
export async function fetchTeamWeekStatus(teamId: string, anchorDate: string): Promise<Record<string, DaySession["status"]>> {
  const anchor = new Date(`${anchorDate}T00:00:00`);
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const { data, error } = await supabase
    .from("athlete_sessions")
    .select("date, status")
    .eq("team_id", teamId)
    .gte("date", fmt(monday))
    .lte("date", fmt(sunday));
  if (error || !data) return {};
  const out: Record<string, DaySession["status"]> = {};
  for (const row of data as { date: string; status: DaySession["status"] }[]) {
    const prev = out[row.date];
    if (!prev || TEAM_RANK[row.status] > TEAM_RANK[prev]) out[row.date] = row.status;
  }
  return out;
}

/** One entry per team session (group) of each day in the Mon–Sun week containing `anchorDate`. */
export async function fetchTeamWeekSessions(
  teamId: string,
  anchorDate: string,
): Promise<Record<string, { id: string; status: DaySession["status"]; field: boolean }[]>> {
  const anchor = new Date(`${anchorDate}T00:00:00`);
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const { data, error } = await supabase
    .from("athlete_sessions")
    .select("date, status, field, team_session_group_id, created_at")
    .eq("team_id", teamId)
    .gte("date", fmt(monday))
    .lte("date", fmt(sunday))
    .order("created_at", { ascending: true });
  if (error || !data) return {};
  const out: Record<string, { id: string; status: DaySession["status"]; field: boolean }[]> = {};
  for (const row of data as { date: string; status: DaySession["status"]; field: unknown; team_session_group_id: string | null }[]) {
    if (!row.team_session_group_id) continue;
    const day = (out[row.date] ??= []);
    const existing = day.find((s) => s.id === row.team_session_group_id);
    if (!existing) day.push({ id: row.team_session_group_id, status: row.status, field: !!row.field });
    else if (TEAM_RANK[row.status] > TEAM_RANK[existing.status]) existing.status = row.status;
  }
  return out;
}
