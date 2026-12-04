import { useEffect, useMemo, useState } from "react";
import { Search, X } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import { myAthletesQuery } from "@/lib/coach-scope";
import { fetchTeams } from "@/lib/teams";

/**
 * "¿A quién se lo asignás?" for programs (Lab → Lienzo and Programas). Pick by team, division, position or by name;
 * "Marcar estos" selects everyone currently shown, so "M16 · División A · Forwards" is three taps.
 */

type Row = { id: string; name: string; teamIds: string[]; teamNames: string[]; division: string | null; position: string | null };

async function fetchAudience(coachId: string): Promise<{ rows: Row[]; teams: { id: string; name: string }[] }> {
  const [{ data: athletes }, teams] = await Promise.all([myAthletesQuery(coachId, "id, full_name, institution_member_id"), fetchTeams(coachId)]);
  const list = (athletes ?? []) as unknown as { id: string; full_name: string; institution_member_id: string | null }[];
  const memberIds = list.map((a) => a.institution_member_id).filter((x): x is string => Boolean(x));
  const { data: members } = memberIds.length
    ? await supabase.from("institution_members").select("*").in("id", memberIds)
    : { data: [] as { id: string; position?: string | null; division_id?: string | null }[] };
  const mrows = (members ?? []) as { id: string; position?: string | null; division_id?: string | null }[];
  const divIds = [...new Set(mrows.map((m) => m.division_id).filter((x): x is string => Boolean(x)))];
  const { data: divs } = divIds.length
    ? await supabase.from("institution_team_divisions").select("id, name").in("id", divIds)
    : { data: [] as { id: string; name: string }[] };
  const divName = new Map(((divs ?? []) as { id: string; name: string }[]).map((d) => [d.id, d.name]));
  const memberOf = new Map(mrows.map((m) => [m.id, m]));
  return {
    teams: teams.map((t) => ({ id: t.id, name: t.name })),
    rows: list
      .map((a) => {
        const m = a.institution_member_id ? memberOf.get(a.institution_member_id) : undefined;
        const inTeams = teams.filter((t) => t.members.includes(a.id));
        return {
          id: a.id,
          name: a.full_name,
          teamIds: inTeams.map((t) => t.id),
          teamNames: inTeams.map((t) => t.name),
          division: m?.division_id ? (divName.get(m.division_id) ?? null) : null,
          position: m?.position ?? null,
        };
      })
      .sort((x, y) => x.name.localeCompare(y.name)),
  };
}

function Chips<T extends string>({ label, options, value, onChange, render }: {
  label: string;
  options: T[];
  value: T | null;
  onChange: (v: T | null) => void;
  render?: (v: T) => string;
}) {
  if (!options.length) return null;
  return (
    <div className="flex items-center" style={{ gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
      <span style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", width: 62 }}>{label}</span>
      {[null, ...options].map((o) => (
        <button
          key={o ?? "todos"}
          type="button"
          onClick={() => onChange(o)}
          style={{ height: 28, padding: "0 10px", borderRadius: 14, fontSize: 12, cursor: "pointer", border: `1px solid ${value === o ? "#0272B7" : "#E2E8F0"}`, background: value === o ? "#E8F3FA" : "#FFF", color: value === o ? "#0272B7" : "#475569" }}
        >
          {o === null ? "Todos" : render ? render(o) : o}
        </button>
      ))}
    </div>
  );
}

export function AudiencePicker({ coachId, title, subtitle, withStartDate = true, onClose, onConfirm }: {
  coachId: string;
  title: string;
  subtitle?: string;
  withStartDate?: boolean;
  onClose: () => void;
  onConfirm: (athleteIds: string[], startDate: string) => Promise<void> | void;
}) {
  const [data, setData] = useState<{ rows: Row[]; teams: { id: string; name: string }[] } | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [team, setTeam] = useState<string | null>(null);
  const [division, setDivision] = useState<string | null>(null);
  const [position, setPosition] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchAudience(coachId).then(setData);
  }, [coachId]);

  const rows = data?.rows ?? [];
  const inTeam = rows.filter((r) => !team || r.teamIds.includes(team));
  const divisions = useMemo(() => [...new Set(inTeam.map((r) => r.division).filter((x): x is string => Boolean(x)))].sort(), [inTeam]);
  const positions = useMemo(() => [...new Set(inTeam.map((r) => r.position).filter((x): x is string => Boolean(x)))].sort(), [inTeam]);
  const visible = inTeam.filter(
    (r) => (!division || r.division === division) && (!position || r.position === position) && (!q.trim() || `${r.name} ${r.position ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const filtered = Boolean(team || division || position || q.trim());
  const setVisible = (on: boolean) => setPicked((s) => { const n = new Set(s); visible.forEach((r) => (on ? n.add(r.id) : n.delete(r.id))); return n; });
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="fixed inset-0 flex items-center justify-center p-4" style={{ background: "rgba(15,23,42,0.35)", zIndex: 60 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[calc(100dvh-32px)] flex-col overflow-hidden" style={{ width: 520, maxWidth: "100%", background: "#FFF", borderRadius: 16, boxShadow: "0 8px 32px rgba(0,0,0,0.12)" }}>
        <div className="flex items-center" style={{ padding: "16px 20px", borderBottom: "1px solid #E2E8F0" }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "#111827" }}>{title}</span>
            {subtitle ? <span style={{ display: "block", fontSize: 12, color: "#94A3B8" }}>{subtitle}</span> : null}
          </span>
          <button type="button" aria-label="Cerrar" onClick={onClose}><X size={18} color="#94A3B8" /></button>
        </div>

        <div style={{ padding: "12px 20px 0" }}>
          <div className="relative" style={{ marginBottom: 10 }}>
            <Search size={14} color="#94A3B8" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o puesto" style={{ width: "100%", height: 36, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 10px 0 32px", fontSize: 13, outline: "none" }} />
          </div>
          {data ? (
            <>
              <Chips
                label="Equipo"
                options={data.teams.map((t) => t.id)}
                value={team}
                onChange={(v) => { setTeam(v); setDivision(null); setPosition(null); }}
                render={(id) => data.teams.find((t) => t.id === id)?.name ?? ""}
              />
              <Chips label="División" options={divisions} value={division} onChange={setDivision} />
              <Chips label="Puesto" options={positions} value={position} onChange={setPosition} />
            </>
          ) : null}
          <div className="flex items-center" style={{ gap: 12, fontSize: 12, padding: "4px 0 8px", borderBottom: "1px solid #F1F5F9" }}>
            <button type="button" onClick={() => setVisible(true)} style={{ color: "#0272B7", fontWeight: 600 }}>Marcar {filtered ? "estos" : "todos"} ({visible.length})</button>
            <button type="button" onClick={() => setVisible(false)} style={{ color: "#64748B" }}>Desmarcar {filtered ? "estos" : "todos"}</button>
            <span style={{ flex: 1, textAlign: "right", color: "#94A3B8" }}>{picked.size} elegidos</span>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "4px 20px 12px", minHeight: 160 }}>
          {!data ? (
            <p style={{ fontSize: 13, color: "#94A3B8", padding: "12px 0" }}>Cargando…</p>
          ) : visible.length === 0 ? (
            <p style={{ fontSize: 13, color: "#94A3B8", padding: "12px 0" }}>{rows.length ? "Nadie coincide." : "Todavía no tenés atletas."}</p>
          ) : (
            visible.map((r) => (
              <label key={r.id} className="flex items-center" style={{ gap: 10, padding: "7px 0", fontSize: 13, color: "#111827", cursor: "pointer" }}>
                <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block" }}>{r.name}</span>
                  {r.teamNames.length ? <span style={{ display: "block", fontSize: 11, color: "#94A3B8" }}>{r.teamNames.join(", ")}</span> : null}
                </span>
                {r.division ? <span style={{ fontSize: 11, color: "#0272B7", background: "#E8F3FA", borderRadius: 6, padding: "2px 7px" }}>{r.division}</span> : null}
                {r.position ? <span style={{ fontSize: 11, color: "#64748B", background: "#F1F5F9", borderRadius: 6, padding: "2px 7px" }}>{r.position}</span> : null}
              </label>
            ))
          )}
        </div>

        <div className="flex items-center" style={{ gap: 10, padding: "12px 20px", borderTop: "1px solid #E2E8F0" }}>
          {withStartDate ? (
            <label style={{ fontSize: 12, color: "#374151", display: "flex", alignItems: "center", gap: 8 }}>
              Empieza el
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={{ height: 34, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 8px", fontSize: 13 }} />
            </label>
          ) : null}
          <div style={{ flex: 1 }} />
          <button type="button" onClick={onClose} style={{ height: 36, padding: "0 14px", borderRadius: 9, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 13, cursor: "pointer" }}>Cancelar</button>
          <button
            type="button"
            disabled={!picked.size || saving || (withStartDate && !startDate)}
            onClick={async () => {
              setSaving(true);
              try {
                await onConfirm([...picked], startDate);
              } finally {
                setSaving(false);
              }
            }}
            style={{ height: 36, padding: "0 16px", borderRadius: 9, border: 0, background: "#111827", color: "#FFF", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            {saving ? "Asignando…" : `Asignar a ${picked.size} ${picked.size === 1 ? "atleta" : "atletas"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
