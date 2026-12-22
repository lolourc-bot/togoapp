import { useEffect, useMemo, useState } from "react";
import { Select } from "@/components/togo/Dropdown";
import { toast } from "sonner";
import { Plus, Trophy, X } from "@/components/togo/icons";
import {
  deleteMatch,
  fetchMatchPlayers,
  fetchPlayerStats,
  fetchTeamMatches,
  playedMinutes,
  resultLabel,
  resultTone,
  saveMatch,
  type Match,
  type MatchInput,
  type MatchPlayer,
  type PlayerStats,
} from "@/lib/matches";
import { fetchAthleteDivisions, fetchDivisions, type Division } from "@/lib/divisions";

/**
 * Club team → Partidos (coach app). The coach loads each match with the line-up (called up, starter, minute in/out)
 * and the minutes count builds itself: matches, starts and minutes per player, overall and over the last 30 days.
 */

type Member = { id: string; name: string };

const card: React.CSSProperties = { backgroundColor: "#FFFFFF", borderRadius: 12, border: "1px solid #E2E8F0" };
const input: React.CSSProperties = { height: 36, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 10px", fontSize: 13, color: "#111827", background: "#FFF", outline: "none", width: "100%" };
const label: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: "#64748B", marginBottom: 4, display: "block" };
const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}/${y?.slice(2)}`;
};
const daysAgoIso = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const TONE: Record<"win" | "draw" | "loss", { bg: string; color: string; label: string }> = {
  win: { bg: "#F0FDF4", color: "#15803D", label: "G" },
  draw: { bg: "#F1F5F9", color: "#475569", label: "E" },
  loss: { bg: "#FEF2F2", color: "#B91C1C", label: "P" },
};

export function TeamMatches({ institutionTeamId, members, canEdit = true }: { institutionTeamId: string; members: Member[]; canEdit?: boolean }) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [stats, setStats] = useState<Map<string, PlayerStats>>(new Map());
  const [recent, setRecent] = useState<Map<string, PlayerStats>>(new Map());
  const [view, setView] = useState<"partidos" | "minutos">("partidos");
  const [editing, setEditing] = useState<Match | "new" | null>(null);
  const [loading, setLoading] = useState(true);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [divOf, setDivOf] = useState<Map<string, string | null>>(new Map());
  const [divFilter, setDivFilter] = useState<string>("all");
  const ids = members.map((m) => m.id);
  const key = ids.join(",");

  const load = async () => {
    const [m, s, r, d, dv] = await Promise.all([
      fetchTeamMatches(institutionTeamId),
      fetchPlayerStats(ids),
      fetchPlayerStats(ids, daysAgoIso(30)),
      fetchDivisions([institutionTeamId]),
      fetchAthleteDivisions(ids),
    ]);
    setDivisions(d);
    setDivOf(dv);
    setMatches(m);
    setStats(s);
    setRecent(r);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [institutionTeamId, key]);

  const divName = new Map(divisions.map((d) => [d.id, d.name]));
  const shownMatches = matches.filter((m) => divFilter === "all" || m.divisionId === divFilter);
  const table = useMemo(
    () =>
      members
        .filter((m) => divFilter === "all" || divOf.get(m.id) === divFilter)
        .map((m) => ({ ...m, s: stats.get(m.id), r: recent.get(m.id) }))
        .sort((a, b) => (b.s?.minutes ?? 0) - (a.s?.minutes ?? 0) || a.name.localeCompare(b.name)),
    [members, stats, recent, divFilter, divOf],
  );

  return (
    <div className="flex flex-col" style={{ gap: 14 }}>
      <div className="flex items-center" style={{ gap: 10 }}>
        <div className="flex items-center gap-1" style={{ backgroundColor: "#F1F5F9", borderRadius: 10, padding: 3 }}>
          {(
            [
              ["partidos", `Partidos (${matches.length})`],
              ["minutos", "Minutos por jugador"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              style={{ padding: "6px 12px", fontSize: 13, fontWeight: 500, borderRadius: 8, border: 0, cursor: "pointer", background: view === v ? "#FFF" : "transparent", color: view === v ? "#111827" : "#64748B", boxShadow: view === v ? "0 1px 2px rgba(0,0,0,0.06)" : "none" }}
            >
              {l}
            </button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        {canEdit ? (
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="inline-flex items-center"
          style={{ gap: 6, height: 36, padding: "0 14px", borderRadius: 9, border: 0, background: "#111827", color: "#FFF", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
        >
          <Plus size={14} /> Cargar partido
        </button>
        ) : null}
      </div>

      {divisions.length ? (
        <div className="flex items-center" style={{ gap: 6, flexWrap: "wrap" }}>
          {[{ id: "all", name: "Todas las divisiones" }, ...divisions].map((d) => (
            <button key={d.id} type="button" onClick={() => setDivFilter(d.id)} style={{ height: 28, padding: "0 12px", borderRadius: 14, fontSize: 12, cursor: "pointer", border: `1px solid ${divFilter === d.id ? "#0272B7" : "#E2E8F0"}`, background: divFilter === d.id ? "#E8F3FA" : "#FFF", color: divFilter === d.id ? "#0272B7" : "#475569" }}>
              {d.name}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>
      ) : view === "partidos" ? (
        shownMatches.length === 0 ? (
          <div style={{ ...card, padding: 28, textAlign: "center" }}>
            <Trophy size={22} color="#CBD5E1" style={{ margin: "0 auto 8px" }} />
            <p style={{ fontSize: 13, color: "#94A3B8" }}>{canEdit ? "Todavía no cargaste partidos. Cargá el primero y se arma solo el contador de minutos." : "Todavía no hay partidos cargados."}</p>
          </div>
        ) : (
          <div style={{ ...card, overflow: "hidden" }}>
            {shownMatches.map((m, i) => {
              const tone = resultTone(m);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => canEdit && setEditing(m)}
                  className="flex w-full items-center hover:bg-[#FAFAFA]"
                  style={{ gap: 12, padding: "12px 16px", border: 0, borderBottom: i < shownMatches.length - 1 ? "1px solid #F1F5F9" : "none", background: "transparent", textAlign: "left", cursor: "pointer" }}
                >
                  <span style={{ width: 54, fontSize: 12, color: "#64748B" }}>{fmtDate(m.date)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#111827" }}>
                      {m.venue === "visitante" ? "@ " : "vs "}
                      {m.rival}
                    </span>
                    {m.competition || m.divisionId ? (
                      <span style={{ display: "block", fontSize: 11, color: "#94A3B8" }}>
                        {[m.divisionId ? `División ${divName.get(m.divisionId) ?? ""}` : null, m.competition].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                  </span>
                  {tone ? (
                    <span style={{ fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "2px 7px", background: TONE[tone].bg, color: TONE[tone].color }}>{TONE[tone].label}</span>
                  ) : null}
                  <span style={{ width: 56, textAlign: "right", fontSize: 14, fontWeight: 700, color: "#111827" }}>{resultLabel(m) ?? "—"}</span>
                </button>
              );
            })}
          </div>
        )
      ) : (
        <div style={{ ...card, overflow: "hidden" }}>
          <div className="grid" style={{ gridTemplateColumns: "2fr repeat(4, 1fr)", padding: "10px 16px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", fontSize: 11, fontWeight: 600, color: "#94A3B8" }}>
            <span>Jugador</span>
            <span style={{ textAlign: "center" }}>Partidos</span>
            <span style={{ textAlign: "center" }}>Titular</span>
            <span style={{ textAlign: "center" }}>Minutos</span>
            <span style={{ textAlign: "center" }}>Últ. 30 días</span>
          </div>
          {table.map((p, i) => (
            <div key={p.id} className="grid items-center" style={{ gridTemplateColumns: "2fr repeat(4, 1fr)", padding: "10px 16px", borderBottom: i < table.length - 1 ? "1px solid #F8FAFC" : "none", fontSize: 13 }}>
              <span style={{ color: "#111827", fontWeight: 500 }}>{p.name}</span>
              <span style={{ textAlign: "center", color: "#374151" }}>{p.s?.matches ?? 0}</span>
              <span style={{ textAlign: "center", color: "#374151" }}>{p.s?.starts ?? 0}</span>
              <span style={{ textAlign: "center", color: "#111827", fontWeight: 700 }}>{p.s?.minutes ?? 0}'</span>
              <span style={{ textAlign: "center", color: "#374151" }}>{p.r?.minutes ?? 0}'</span>
            </div>
          ))}
        </div>
      )}

      {editing ? (
        <MatchModal
          match={editing === "new" ? null : editing}
          members={members}
          divisions={divisions}
          divOf={divOf}
          defaultDivision={divFilter === "all" ? null : divFilter}
          defaultDuration={matches[0]?.durationMinutes ?? 90}
          onClose={() => setEditing(null)}
          onSave={async (input, players) => {
            try {
              await saveMatch(institutionTeamId, editing === "new" ? null : editing.id, input, players);
              toast.success(editing === "new" ? "Partido cargado" : "Partido actualizado");
              setEditing(null);
              load();
            } catch {
              toast.error("No se pudo guardar el partido");
            }
          }}
          onDelete={
            editing === "new"
              ? undefined
              : async () => {
                  try {
                    await deleteMatch(editing.id);
                    toast.success("Partido borrado");
                    setEditing(null);
                    load();
                  } catch {
                    toast.error("No se pudo borrar");
                  }
                }
          }
        />
      ) : null}
    </div>
  );
}

function MatchModal({ match, members, divisions, divOf, defaultDivision, defaultDuration, onClose, onSave, onDelete }: {
  match: Match | null;
  members: Member[];
  divisions: Division[];
  divOf: Map<string, string | null>;
  defaultDivision: string | null;
  defaultDuration: number;
  onClose: () => void;
  onSave: (input: MatchInput, players: MatchPlayer[]) => Promise<void>;
  onDelete?: (() => Promise<void>) | undefined;
}) {
  const [date, setDate] = useState(match?.date ?? daysAgoIso(0));
  const [kickoff, setKickoff] = useState(match?.kickoff ?? "");
  const [rival, setRival] = useState(match?.rival ?? "");
  const [competition, setCompetition] = useState(match?.competition ?? "");
  const [venue, setVenue] = useState<Match["venue"]>(match?.venue ?? "local");
  const [duration, setDuration] = useState(String(match?.durationMinutes ?? defaultDuration));
  const [ours, setOurs] = useState(match?.ourScore != null ? String(match.ourScore) : "");
  const [theirs, setTheirs] = useState(match?.rivalScore != null ? String(match.rivalScore) : "");
  const [players, setPlayers] = useState<MatchPlayer[]>(
    members.map((m) => ({ athleteId: m.id, calledUp: false, started: false, minuteIn: null, minuteOut: null, minutes: 0 })),
  );
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [divisionId, setDivisionId] = useState<string | null>(match ? match.divisionId : defaultDivision);
  const [showAll, setShowAll] = useState(false);
  const dur = Math.max(1, Math.min(300, Number(duration) || 90));

  useEffect(() => {
    if (!match) return;
    fetchMatchPlayers(match.id).then((rows) => {
      const byId = new Map(rows.map((r) => [r.athleteId, r]));
      setPlayers(members.map((m) => byId.get(m.id) ?? { athleteId: m.id, calledUp: false, started: false, minuteIn: null, minuteOut: null, minutes: 0 }));
    });
  }, [match?.id]);

  const set = (id: string, patch: Partial<MatchPlayer>) => setPlayers((prev) => prev.map((p) => (p.athleteId === id ? { ...p, ...patch } : p)));
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.min(300, Math.round(Number(v)))));
  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  const calledUp = players.filter((p) => p.calledUp).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(15,23,42,0.35)" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[calc(100dvh-32px)] flex-col overflow-hidden" style={{ width: 640, maxWidth: "100%", background: "#FFF", borderRadius: 16, boxShadow: "0 8px 32px rgba(0,0,0,0.12)" }}>
        <div className="flex items-center" style={{ padding: "18px 22px", borderBottom: "1px solid #E2E8F0" }}>
          <span style={{ flex: 1, fontSize: 16, fontWeight: 700, color: "#111827" }}>{match ? "Editar partido" : "Cargar partido"}</span>
          <button type="button" aria-label="Cerrar" onClick={onClose}>
            <X size={18} color="#94A3B8" />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px" }}>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 12 }}>
            <label><span style={label}>Fecha</span><input type="date" style={input} value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <label><span style={label}>Hora (opcional)</span><input type="time" style={input} value={kickoff} onChange={(e) => setKickoff(e.target.value)} /></label>
            <label><span style={label}>Duración (min)</span><NumField value={duration} onChange={setDuration} ariaLabel="Duración en minutos" /></label>
          </div>
          <div className="grid" style={{ gridTemplateColumns: "2fr 1fr", gap: 10, marginBottom: 12 }}>
            <label><span style={label}>Rival</span><input style={input} value={rival} onChange={(e) => setRival(e.target.value)} placeholder="Ej. Club Atlético Norte" /></label>
            <label><span style={label}>Torneo (opcional)</span><input style={input} value={competition} onChange={(e) => setCompetition(e.target.value)} placeholder="Ej. Apertura" /></label>
          </div>
          <div className="flex items-end" style={{ gap: 10, marginBottom: 18 }}>
            <div>
              <span style={label}>Condición</span>
              <div className="flex" style={{ gap: 6 }}>
                {(["local", "visitante", "neutral"] as const).map((v) => (
                  <button key={v} type="button" onClick={() => setVenue(v)} style={{ height: 34, padding: "0 12px", borderRadius: 8, fontSize: 12, cursor: "pointer", border: `1px solid ${venue === v ? "#0272B7" : "#E2E8F0"}`, background: venue === v ? "#E8F3FA" : "#FFF", color: venue === v ? "#0272B7" : "#374151" }}>
                    {v[0]!.toUpperCase() + v.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ flex: 1 }} />
            <label style={{ width: 76 }}><span style={label}>Nosotros</span><NumField value={ours} onChange={setOurs} center ariaLabel="Goles o puntos nuestros" /></label>
            <span style={{ paddingBottom: 8, color: "#94A3B8" }}>-</span>
            <label style={{ width: 76 }}><span style={label}>Rival</span><NumField value={theirs} onChange={setTheirs} center ariaLabel="Goles o puntos del rival" /></label>
          </div>

          {divisions.length ? (
            <label style={{ display: "block", marginBottom: 14 }}>
              <span style={label}>División que jugó</span>
              <Select value={divisionId ?? ""} onChange={(e) => setDivisionId(e.target.value || null)} style={{ ...input, maxWidth: 220 }}>
                <option value="">Toda la categoría</option>
                {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </label>
          ) : null}
          <div className="flex items-center" style={{ marginBottom: 8 }}>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: "#111827" }}>Jugadores</span>
            <span style={{ fontSize: 12, color: "#94A3B8" }}>{calledUp} convocados</span>
          </div>
          {members.length === 0 ? (
            <p style={{ fontSize: 12, color: "#94A3B8" }}>El equipo todavía no tiene jugadores.</p>
          ) : (
            <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden" }}>
              <div className="grid" style={{ gridTemplateColumns: "28px 2fr 70px 70px 70px 60px", gap: 6, padding: "8px 12px", background: "#F8FAFC", fontSize: 10.5, fontWeight: 600, color: "#94A3B8", alignItems: "center" }}>
                <span />
                <span>Jugador</span>
                <span style={{ textAlign: "center" }}>Titular</span>
                <span style={{ textAlign: "center" }}>Entró</span>
                <span style={{ textAlign: "center" }}>Salió</span>
                <span style={{ textAlign: "right" }}>Min.</span>
              </div>
              {players
                .filter((p) => !divisionId || showAll || p.calledUp || divOf.get(p.athleteId) === divisionId)
                .map((p) => {
                const mins = playedMinutes(p, dur);
                return (
                  <div key={p.athleteId} className="grid" style={{ gridTemplateColumns: "28px 2fr 70px 70px 70px 60px", gap: 6, padding: "6px 12px", alignItems: "center", borderTop: "1px solid #F1F5F9", opacity: p.calledUp ? 1 : 0.55 }}>
                    <input type="checkbox" aria-label={`Convocado: ${nameOf.get(p.athleteId)}`} checked={p.calledUp} onChange={(e) => set(p.athleteId, { calledUp: e.target.checked, ...(e.target.checked ? {} : { started: false, minuteIn: null, minuteOut: null }) })} />
                    <span style={{ fontSize: 13, color: "#111827" }}>{nameOf.get(p.athleteId)}</span>
                    <span style={{ textAlign: "center" }}>
                      <input type="checkbox" aria-label="Titular" disabled={!p.calledUp} checked={p.started} onChange={(e) => set(p.athleteId, { started: e.target.checked, minuteIn: null })} />
                    </span>
                    {p.started ? (
                      <span style={{ textAlign: "center", fontSize: 12, color: "#94A3B8" }}>0'</span>
                    ) : (
                      <NumField small center disabled={!p.calledUp} placeholder="—" ariaLabel="Minuto en que entró" value={p.minuteIn == null ? "" : String(p.minuteIn)} onChange={(v) => set(p.athleteId, { minuteIn: num(v) })} />
                    )}
                    <NumField small center disabled={!p.calledUp} placeholder={String(dur)} ariaLabel="Minuto en que salió" value={p.minuteOut == null ? "" : String(p.minuteOut)} onChange={(v) => set(p.athleteId, { minuteOut: num(v) })} />
                    <span style={{ textAlign: "right", fontSize: 13, fontWeight: 700, color: mins ? "#111827" : "#CBD5E1" }}>{mins}'</span>
                  </div>
                );
              })}
            </div>
          )}
          {divisionId && !showAll ? (
            <button type="button" onClick={() => setShowAll(true)} style={{ fontSize: 12, color: "#0272B7", marginTop: 8 }}>
              Mostrar todo el plantel (para sumar jugadores de otra división)
            </button>
          ) : null}
          <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 8 }}>
            Tildá a los convocados. Titular juega desde el minuto 0; los suplentes, desde que entraron. Si no salió, juega hasta el final.
          </p>
        </div>

        <div className="flex items-center" style={{ gap: 10, padding: "12px 22px", borderTop: "1px solid #E2E8F0" }}>
          {onDelete ? (
            confirmDelete ? (
              <span style={{ fontSize: 12, color: "#374151" }}>
                ¿Borrar el partido?
                <button type="button" style={{ marginLeft: 8, color: "#94A3B8" }} onClick={() => setConfirmDelete(false)}>No</button>
                <button type="button" style={{ marginLeft: 8, color: "#EF4444", fontWeight: 600 }} onClick={onDelete}>Sí, borrar</button>
              </span>
            ) : (
              <button type="button" style={{ fontSize: 12, color: "#EF4444" }} onClick={() => setConfirmDelete(true)}>Borrar partido</button>
            )
          ) : null}
          <div style={{ flex: 1 }} />
          <button type="button" onClick={onClose} style={{ height: 38, padding: "0 16px", borderRadius: 9, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 13, color: "#374151", cursor: "pointer" }}>Cancelar</button>
          <button
            type="button"
            disabled={saving || !rival.trim() || !date}
            onClick={async () => {
              setSaving(true);
              await onSave(
                {
                  date,
                  kickoff: kickoff || null,
                  rival: rival.trim(),
                  competition: competition.trim() || null,
                  venue,
                  durationMinutes: dur,
                  ourScore: ours === "" ? null : Number(ours),
                  rivalScore: theirs === "" ? null : Number(theirs),
                  notes: null,
                  divisionId,
                },
                players,
              );
              setSaving(false);
            }}
            style={{ height: 38, padding: "0 18px", borderRadius: 9, border: 0, background: "#111827", color: "#FFF", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            {saving ? "Guardando…" : "Guardar partido"}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Number box that's easy to fix: digits only, selects everything on focus (type to replace), and a small ✕ to clear
 * it. Empty is allowed (means "not set").
 */
function NumField({ value, onChange, placeholder, disabled = false, center = false, small = false, ariaLabel }: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  center?: boolean;
  small?: boolean;
  ariaLabel: string;
}) {
  return (
    <span style={{ position: "relative", display: "block" }}>
      <input
        inputMode="numeric"
        aria-label={ariaLabel}
        disabled={disabled}
        placeholder={placeholder}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 3))}
        style={{ ...input, height: small ? 30 : 36, textAlign: center ? "center" : "left", paddingRight: value && !disabled ? 20 : 10 }}
      />
      {value && !disabled ? (
        <button
          type="button"
          aria-label={`Borrar ${ariaLabel.toLowerCase()}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange("")}
          style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, borderRadius: 8, border: 0, background: "#E2E8F0", color: "#475569", fontSize: 10, lineHeight: "16px", cursor: "pointer", padding: 0 }}
        >
          ✕
        </button>
      ) : null}
    </span>
  );
}
