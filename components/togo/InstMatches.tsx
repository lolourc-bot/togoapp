import { useEffect, useState } from "react";
import { Select } from "@/components/togo/Dropdown";
import { supabase } from "@/lib/supabase";
import { Header } from "./InstScreens";
import { TeamMatches } from "./TeamMatches";

/** Club → Partidos (admin): pick a team and see / load its matches and minutes, same screen the coaches use. */
type TeamOption = { id: string; name: string; members: { id: string; name: string }[] };

async function fetchTeamsWithPlayers(institutionId: string): Promise<TeamOption[]> {
  const [{ data: teams }, { data: members }, { data: athletes }] = await Promise.all([
    supabase.from("institution_teams").select("id, name").eq("institution_id", institutionId).order("name"),
    supabase.from("institution_members").select("id, team_id").eq("institution_id", institutionId),
    supabase.from("athletes").select("id, full_name, institution_member_id").eq("institution_id", institutionId),
  ]);
  const athleteByMember = new Map(
    ((athletes ?? []) as { id: string; full_name: string; institution_member_id: string | null }[]).map((a) => [a.institution_member_id, a]),
  );
  return ((teams ?? []) as { id: string; name: string }[]).map((t) => ({
    id: t.id,
    name: t.name,
    members: ((members ?? []) as { id: string; team_id: string | null }[])
      .filter((m) => m.team_id === t.id)
      .map((m) => athleteByMember.get(m.id))
      .filter((a): a is { id: string; full_name: string; institution_member_id: string | null } => Boolean(a))
      .map((a) => ({ id: a.id, name: a.full_name }))
      .sort((x, y) => x.name.localeCompare(y.name)),
  }));
}

export function InstMatchesPanel({ institutionId }: { institutionId: string }) {
  const [teams, setTeams] = useState<TeamOption[] | null>(null);
  const [teamId, setTeamId] = useState("");
  useEffect(() => {
    fetchTeamsWithPlayers(institutionId).then((t) => {
      setTeams(t);
      setTeamId((cur) => cur || t[0]?.id || "");
    });
  }, [institutionId]);
  const team = teams?.find((t) => t.id === teamId) ?? null;
  return (
    <div>
      <Header title="Partidos">
        {teams && teams.length > 0 ? (
          <Select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            aria-label="Equipo"
            style={{ height: 36, border: "1px solid #E2E8F0", borderRadius: 9, padding: "0 12px", fontSize: 13, color: "#111827", background: "#FFF" }}
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </Select>
        ) : null}
      </Header>
      <div style={{ padding: "0 32px 32px" }}>
        {!teams ? (
          <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>
        ) : !team ? (
          <p style={{ fontSize: 13, color: "#94A3B8" }}>Creá un equipo para cargar sus partidos.</p>
        ) : (
          <TeamMatches key={team.id} institutionTeamId={team.id} members={team.members} />
        )}
      </div>
    </div>
  );
}
