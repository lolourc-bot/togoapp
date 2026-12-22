import { useEffect, useMemo, useState } from "react";
import { Select } from "@/components/togo/Dropdown";
import { toast } from "sonner";
import { Activity, Plus, X } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import { Av, Field, Header, Modal, ModalFooter, SearchBox, darkBtn, inputStyle, outlineBtn } from "./InstScreens";
import {
  AVAILABILITY,
  BODY_ZONES,
  INJURY_TYPES,
  PHASES,
  PHASE_LABEL,
  addInjuryUpdate,
  createInjury,
  deleteInjury,
  fetchInjuryUpdates,
  fetchInstitutionInjuries,
  fmtDay,
  returnHint,
  type Injury,
  type InjuryPhase,
  type InjuryUpdate,
  type NewInjury,
} from "@/lib/injuries";

/**
 * Club → Lesiones. The medical staff (and the owner / full access) load injuries and their progress; the list shows
 * who is out, in which phase and when they're expected back.
 */

type Player = { athleteId: string; name: string; team: string | null };

const cardStyle: React.CSSProperties = { background: "#FFFFFF", borderRadius: 14, border: "1px solid #E2E8F0" };
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

async function fetchPlayers(institutionId: string): Promise<Player[]> {
  const [{ data: athletes }, { data: members }, { data: teams }] = await Promise.all([
    supabase.from("athletes").select("id, full_name, institution_member_id").eq("institution_id", institutionId),
    supabase.from("institution_members").select("id, team_id").eq("institution_id", institutionId),
    supabase.from("institution_teams").select("id, name").eq("institution_id", institutionId),
  ]);
  const teamName = new Map(((teams ?? []) as { id: string; name: string }[]).map((t) => [t.id, t.name]));
  const teamOfMember = new Map(((members ?? []) as { id: string; team_id: string | null }[]).map((m) => [m.id, m.team_id]));
  return ((athletes ?? []) as { id: string; full_name: string; institution_member_id: string | null }[])
    .map((a) => {
      const teamId = a.institution_member_id ? teamOfMember.get(a.institution_member_id) : null;
      return { athleteId: a.id, name: a.full_name, team: teamId ? (teamName.get(teamId) ?? null) : null };
    })
    .sort((x, y) => x.name.localeCompare(y.name));
}

export function AvailabilityPill({ injury }: { injury: Pick<Injury, "availability"> }) {
  const a = AVAILABILITY[injury.availability];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, color: a.color, background: a.bg, borderRadius: 20, padding: "3px 9px", whiteSpace: "nowrap" }}>
      <span style={{ width: 6, height: 6, borderRadius: 3, background: a.dot }} />
      {a.label}
    </span>
  );
}

const sideLabel = (s: Injury["side"]) => (s === "izquierda" ? "izq." : s === "derecha" ? "der." : s === "ambas" ? "ambos lados" : "");

export function InjuriesPanel({ institutionId, canManage, staffBar }: { institutionId: string; canManage: boolean; staffBar?: React.ReactNode }) {
  const [injuries, setInjuries] = useState<Injury[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"activas" | "alta" | "todas">("activas");
  const [teamFilter, setTeamFilter] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = () =>
    Promise.all([fetchInstitutionInjuries(institutionId), fetchPlayers(institutionId)]).then(([i, p]) => {
      setInjuries(i);
      setPlayers(p);
      setLoading(false);
    });
  useEffect(() => {
    load();
  }, [institutionId]);

  const teamOf = useMemo(() => new Map(players.map((p) => [p.athleteId, p.team])), [players]);
  const active = injuries.filter((i) => i.phase !== "alta");
  const teamNames = [...new Set(players.map((p) => p.team).filter((x): x is string => Boolean(x)))].sort();
  const list = injuries
    .filter((i) => (filter === "activas" ? i.phase !== "alta" : filter === "alta" ? i.phase === "alta" : true))
    .filter((i) => !teamFilter || teamOf.get(i.athleteId) === teamFilter)
    .filter((i) => !q.trim() || `${i.athleteName} ${i.bodyZone} ${i.diagnosis ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const open = injuries.find((i) => i.id === openId) ?? null;

  return (
    <div>
      <Header title="Lesiones" count={active.length}>
        <SearchBox q={q} setQ={setQ} />
        {canManage ? (
          <button style={darkBtn} onClick={() => setCreating(true)}>
            <Plus size={14} style={{ marginRight: 4 }} />
            Cargar lesión
          </button>
        ) : null}
      </Header>

      {staffBar}
      <div className="flex items-center gap-1" style={{ margin: "0 32px 16px", width: "fit-content", backgroundColor: "#F1F5F9", borderRadius: 10, padding: 3 }}>
        {(
          [
            ["activas", `Activas (${active.length})`],
            ["alta", `Con alta (${injuries.length - active.length})`],
            ["todas", `Todas (${injuries.length})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setFilter(value)}
            className="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
            style={{ backgroundColor: filter === value ? "#FFFFFF" : "transparent", color: filter === value ? "#111827" : "#64748B", boxShadow: filter === value ? "0 1px 2px rgba(0,0,0,0.06)" : "none", border: 0, cursor: "pointer" }}
          >
            {label}
          </button>
        ))}
      </div>

      {teamNames.length > 1 ? (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "0 32px 12px" }}>
          {[null, ...teamNames].map((t) => (
            <button
              key={t ?? "todos"}
              type="button"
              onClick={() => setTeamFilter(t)}
              style={{ height: 28, padding: "0 10px", borderRadius: 14, fontSize: 12, cursor: "pointer", border: `1px solid ${teamFilter === t ? "#0272B7" : "#E2E8F0"}`, background: teamFilter === t ? "#E8F3FA" : "#FFF", color: teamFilter === t ? "#0272B7" : "#475569" }}
            >
              {t ?? "Todos los equipos"}
            </button>
          ))}
        </div>
      ) : null}

      <div style={{ ...cardStyle, margin: "0 32px 32px", overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando…</div>
        ) : list.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>
            {injuries.length === 0
              ? canManage
                ? "No hay lesiones cargadas. ¡Ojalá siga así! 💪"
                : "No hay lesiones cargadas. Las carga el cuerpo médico (invitalo desde Configuración → Accesos y roles)."
              : "No hay lesiones con estos filtros."}
          </div>
        ) : (
          list.map((i, idx) => (
            <button
              key={i.id}
              type="button"
              onClick={() => setOpenId(i.id)}
              className="hover:bg-[#FAFAFA]"
              style={{ display: "flex", width: "100%", alignItems: "center", gap: 12, padding: "14px 20px", borderBottom: idx < list.length - 1 ? "1px solid #F8FAFC" : "none", textAlign: "left", background: "transparent", border: 0, cursor: "pointer" }}
            >
              <Av name={i.athleteName} size={36} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>
                  {i.athleteName}
                  {teamOf.get(i.athleteId) ? <span style={{ fontWeight: 400, color: "#94A3B8" }}> · {teamOf.get(i.athleteId)}</span> : null}
                </div>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                  {i.bodyZone}
                  {i.side ? ` ${sideLabel(i.side)}` : ""}
                  {i.diagnosis ? ` · ${i.diagnosis}` : ""}
                </div>
              </div>
              <div style={{ textAlign: "right", minWidth: 0 }}>
                <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", alignItems: "center" }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: "#374151", background: "#F1F5F9", borderRadius: 6, padding: "3px 8px" }}>{PHASE_LABEL[i.phase]}</span>
                  <AvailabilityPill injury={i} />
                </div>
                <div style={{ fontSize: 11, color: "#94A3B8", marginTop: 4 }}>
                  {i.phase === "alta" ? `Alta ${i.returnedAt ? fmtDay(i.returnedAt) : ""}` : (returnHint(i) ?? `Desde ${fmtDay(i.injuryDate)}`)}
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {creating ? (
        <NewInjuryModal
          players={players}
          onClose={() => setCreating(false)}
          onSave={async (input) => {
            try {
              const id = await createInjury(institutionId, input);
              toast.success("Lesión cargada. Les avisamos a sus entrenadores.");
              setCreating(false);
              await load();
              setOpenId(id);
            } catch {
              toast.error("No se pudo cargar la lesión");
            }
          }}
        />
      ) : null}

      {open ? (
        <InjuryDetail
          injury={open}
          team={teamOf.get(open.athleteId) ?? null}
          canManage={canManage}
          onClose={() => setOpenId(null)}
          onChanged={load}
          onDeleted={() => {
            setOpenId(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}

function NewInjuryModal({ players, onClose, onSave, presetAthleteId }: { players: Player[]; onClose: () => void; onSave: (input: NewInjury) => Promise<void>; presetAthleteId?: string }) {
  const [athleteId, setAthleteId] = useState(presetAthleteId ?? "");
  const [injuryDate, setInjuryDate] = useState(todayIso());
  const [bodyZone, setBodyZone] = useState("");
  const [side, setSide] = useState<Injury["side"]>(null);
  const [injuryType, setInjuryType] = useState("");
  const [context, setContext] = useState<Injury["context"]>(null);
  const [severity, setSeverity] = useState<Injury["severity"]>(null);
  const [diagnosis, setDiagnosis] = useState("");
  const [estimatedReturn, setEstimatedReturn] = useState("");
  const [phase, setPhase] = useState<InjuryPhase>("reposo");
  const [allowedWork, setAllowedWork] = useState("");
  const [surgical, setSurgical] = useState<"si" | "no" | null>(null);
  const [saving, setSaving] = useState(false);
  const [teamFilter, setTeamFilter] = useState<string | null>(null);
  const [playerQuery, setPlayerQuery] = useState("");
  const ok = athleteId && bodyZone && injuryDate;
  const teams = [...new Set(players.map((p) => p.team).filter((x): x is string => Boolean(x)))].sort();
  const shownPlayers = players.filter(
    (p) => (!teamFilter || p.team === teamFilter) && (!playerQuery.trim() || p.name.toLowerCase().includes(playerQuery.trim().toLowerCase())),
  );

  const chips = <T extends string>(value: T | null, set: (v: T | null) => void, options: [T, string][]) => (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => set(value === v ? null : v)}
          style={{ height: 32, padding: "0 12px", borderRadius: 8, fontSize: 12, border: `1px solid ${value === v ? "#0272B7" : "#E2E8F0"}`, background: value === v ? "#E8F3FA" : "#FFF", color: value === v ? "#0272B7" : "#374151", cursor: "pointer" }}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <Modal
      title="Cargar lesión"
      width={560}
      onClose={onClose}
      footer={
        <ModalFooter
          onCancel={onClose}
          ok={saving ? "Guardando…" : "Cargar lesión"}
          disabled={!ok || saving}
          onOk={async () => {
            setSaving(true);
            await onSave({
              athleteId, injuryDate, bodyZone, side, injuryType: injuryType || null, context, severity,
              diagnosis: diagnosis.trim() || null, estimatedReturn: estimatedReturn || null, phase, allowedWork: allowedWork.trim() || null,
              surgical: surgical === "si" ? true : surgical === "no" ? false : null,
            });
            setSaving(false);
          }}
        />
      }
    >
      {presetAthleteId ? (
        <Field label="Jugador">
          <div style={{ ...inputStyle, display: "flex", alignItems: "center", background: "#F8FAFC" }}>
            {players.find((p) => p.athleteId === presetAthleteId)?.name ?? "Jugador"}
          </div>
        </Field>
      ) : (
      <Field label="Jugador">
        {teams.length > 1 ? (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {[null, ...teams].map((t) => (
              <button
                key={t ?? "todos"}
                type="button"
                onClick={() => { setTeamFilter(t); setAthleteId(""); }}
                style={{ height: 28, padding: "0 10px", borderRadius: 14, fontSize: 12, cursor: "pointer", border: `1px solid ${teamFilter === t ? "#0272B7" : "#E2E8F0"}`, background: teamFilter === t ? "#E8F3FA" : "#FFF", color: teamFilter === t ? "#0272B7" : "#475569" }}
              >
                {t ?? "Todos los equipos"}
              </button>
            ))}
          </div>
        ) : null}
        <input style={{ ...inputStyle, marginBottom: 6 }} value={playerQuery} onChange={(e) => setPlayerQuery(e.target.value)} placeholder="Buscar jugador por nombre" />
        <Select style={inputStyle} value={athleteId} onChange={(e) => setAthleteId(e.target.value)}>
          <option value="">{shownPlayers.length ? `Elegí un jugador (${shownPlayers.length})…` : "No hay jugadores con ese filtro"}</option>
          {shownPlayers.map((p) => (
            <option key={p.athleteId} value={p.athleteId}>
              {p.name}
              {p.team && !teamFilter ? ` · ${p.team}` : ""}
            </option>
          ))}
        </Select>
      </Field>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Fecha de la lesión">
          <input type="date" style={inputStyle} value={injuryDate} onChange={(e) => setInjuryDate(e.target.value)} />
        </Field>
        <Field label="Zona">
          <Select style={inputStyle} value={bodyZone} onChange={(e) => setBodyZone(e.target.value)}>
            <option value="">Elegí…</option>
            {BODY_ZONES.map((z) => <option key={z}>{z}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Lado">{chips(side, setSide, [["izquierda", "Izquierdo"], ["derecha", "Derecho"], ["ambas", "Ambos"]])}</Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Tipo">
          <Select style={inputStyle} value={injuryType} onChange={(e) => setInjuryType(e.target.value)}>
            <option value="">Sin especificar</option>
            {INJURY_TYPES.map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Vuelta estimada (opcional)">
          <input type="date" style={inputStyle} value={estimatedReturn} onChange={(e) => setEstimatedReturn(e.target.value)} min={injuryDate} />
        </Field>
      </div>
      <Field label="Dónde fue">{chips(context, setContext, [["partido", "Partido"], ["entrenamiento", "Entrenamiento"], ["otro", "Otro"]])}</Field>
      <Field label="Gravedad">{chips(severity, setSeverity, [["leve", "Leve"], ["moderada", "Moderada"], ["grave", "Grave"]])}</Field>
      <Field label="¿Es quirúrgica?">{chips(surgical, setSurgical, [["si", "Sí, quirúrgica"], ["no", "No"]])}</Field>
      <Field label="Diagnóstico">
        <textarea style={{ ...inputStyle, height: 70, padding: "8px 12px", resize: "none" }} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Ej. Desgarro grado 1 del bíceps femoral" />
      </Field>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Fase inicial">
          <Select style={inputStyle} value={phase} onChange={(e) => setPhase(e.target.value as InjuryPhase)}>
            {PHASES.filter((p) => p.key !== "alta").map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </Select>
        </Field>
        <Field label="Puede trabajar (opcional)">
          <input style={inputStyle} value={allowedWork} onChange={(e) => setAllowedWork(e.target.value)} placeholder="Ej. Tren superior" />
        </Field>
      </div>
    </Modal>
  );
}

function InjuryDetail({ injury, team, canManage, onClose, onChanged, onDeleted }: {
  injury: Injury;
  team: string | null;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [updates, setUpdates] = useState<InjuryUpdate[]>([]);
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<InjuryPhase>(injury.phase);
  const [allowedWork, setAllowedWork] = useState("");
  const [estimatedReturn, setEstimatedReturn] = useState(injury.estimatedReturn ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadUpdates = () => fetchInjuryUpdates(injury.id).then(setUpdates);
  useEffect(() => {
    loadUpdates();
    setPhase(injury.phase);
    setEstimatedReturn(injury.estimatedReturn ?? "");
  }, [injury.id, injury.phase, injury.estimatedReturn]);

  const save = async (override?: Partial<{ note: string; phase: InjuryPhase }>) => {
    const text = (override?.note ?? note).trim();
    if (!text) return;
    setSaving(true);
    try {
      await addInjuryUpdate(injury.id, {
        note: text,
        phase: override?.phase ?? (phase !== injury.phase ? phase : null),
        allowedWork: allowedWork.trim() || null,
        estimatedReturn: estimatedReturn && estimatedReturn !== injury.estimatedReturn ? estimatedReturn : null,
      });
      setNote("");
      setAllowedWork("");
      toast.success(override?.phase === "alta" ? "Alta cargada" : "Evolución guardada");
      await loadUpdates();
      onChanged();
    } catch {
      toast.error("No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const row = (label: string, value: string | null | undefined) =>
    value ? (
      <div style={{ display: "flex", gap: 10, fontSize: 13, padding: "6px 0", borderBottom: "1px solid #F8FAFC" }}>
        <span style={{ width: 130, flexShrink: 0, color: "#94A3B8" }}>{label}</span>
        <span style={{ color: "#111827" }}>{value}</span>
      </div>
    ) : null;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(15,23,42,0.25)" }} onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 460, maxWidth: "100vw", background: "#FFF", boxShadow: "-12px 0 40px rgba(15,23,42,0.12)", display: "flex", flexDirection: "column" }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "20px 22px", borderBottom: "1px solid #E2E8F0" }}>
          <Av name={injury.athleteName} size={42} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{injury.athleteName}</div>
            <div style={{ fontSize: 12, color: "#94A3B8" }}>
              {team ?? "Sin equipo"} · desde {fmtDay(injury.injuryDate)}
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: "#374151", background: "#F1F5F9", borderRadius: 6, padding: "3px 8px" }}>{PHASE_LABEL[injury.phase]}</span>
              <AvailabilityPill injury={injury} />
            </div>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose}>
            <X size={18} color="#94A3B8" />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px" }}>
          {row("Lesión", `${injury.bodyZone}${injury.side ? ` (${sideLabel(injury.side)})` : ""}${injury.injuryType ? ` · ${injury.injuryType}` : ""}`)}
          {row("Diagnóstico", injury.diagnosis)}
          {row("Gravedad", injury.severity ? injury.severity[0]!.toUpperCase() + injury.severity.slice(1) : null)}
          {row("Quirúrgica", injury.surgical == null ? null : injury.surgical ? "Sí" : "No")}
          {row("Dónde fue", injury.context ? injury.context[0]!.toUpperCase() + injury.context.slice(1) : null)}
          {row("Vuelta estimada", injury.phase === "alta" ? null : injury.estimatedReturn ? (returnHint(injury) ?? fmtDay(injury.estimatedReturn)) : "Sin fecha")}
          {row("Alta", injury.phase === "alta" && injury.returnedAt ? fmtDay(injury.returnedAt) : null)}
          {row("Puede trabajar", injury.allowedWork)}

          {canManage && injury.phase !== "alta" ? (
            <div style={{ ...cardStyle, padding: 14, marginTop: 18, background: "#F8FAFC" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 10 }}>Nueva evolución</div>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Cómo viene: dolor, movilidad, estudios, lo que hizo…"
                style={{ ...inputStyle, height: 76, padding: "8px 12px", resize: "none", marginBottom: 10 }}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                <label style={{ fontSize: 11, color: "#64748B" }}>
                  Fase
                  <Select style={{ ...inputStyle, marginTop: 4 }} value={phase} onChange={(e) => setPhase(e.target.value as InjuryPhase)}>
                    {PHASES.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                  </Select>
                </label>
                <label style={{ fontSize: 11, color: "#64748B" }}>
                  Vuelta estimada (opcional)
                  <input type="date" style={{ ...inputStyle, marginTop: 4 }} value={estimatedReturn} onChange={(e) => setEstimatedReturn(e.target.value)} />
                </label>
              </div>
              <label style={{ fontSize: 11, color: "#64748B", display: "block", marginBottom: 12 }}>
                Qué puede trabajar
                <input style={{ ...inputStyle, marginTop: 4 }} value={allowedWork} onChange={(e) => setAllowedWork(e.target.value)} placeholder="Ej. Trote suave 15', bici, tren superior" />
              </label>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" style={{ ...darkBtn, flex: 1 }} disabled={saving || !note.trim()} onClick={() => save()}>
                  {saving ? "Guardando…" : "Guardar evolución"}
                </button>
                <button
                  type="button"
                  style={{ ...outlineBtn, color: "#15803D", borderColor: "#BBF7D0" }}
                  disabled={saving}
                  onClick={() => save({ note: note.trim() || "Alta médica", phase: "alta" })}
                >
                  Dar el alta
                </button>
              </div>
            </div>
          ) : null}

          <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", margin: "20px 0 10px", display: "flex", alignItems: "center", gap: 6 }}>
            <Activity size={14} color="#94A3B8" /> Evolución
          </div>
          {updates.length === 0 ? (
            <p style={{ fontSize: 12, color: "#94A3B8" }}>Todavía no hay novedades cargadas.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {updates.map((u) => (
                <div key={u.id} style={{ borderLeft: "2px solid #E2E8F0", paddingLeft: 12 }}>
                  <div style={{ fontSize: 11, color: "#94A3B8" }}>
                    {fmtDay(u.createdAt)}
                    {u.authorName ? ` · ${u.authorName}` : ""}
                    {u.phase ? ` · pasa a ${PHASE_LABEL[u.phase]}` : ""}
                  </div>
                  <div style={{ fontSize: 13, color: "#111827", marginTop: 2, whiteSpace: "pre-wrap" }}>{u.note}</div>
                  {u.allowedWork ? <div style={{ fontSize: 12, color: "#0272B7", marginTop: 3 }}>Puede: {u.allowedWork}</div> : null}
                  {u.estimatedReturn ? <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>Nueva fecha estimada: {fmtDay(u.estimatedReturn)}</div> : null}
                </div>
              ))}
            </div>
          )}
        </div>

        {canManage ? (
          <div style={{ padding: "12px 22px", borderTop: "1px solid #E2E8F0", textAlign: "center" }}>
            {confirmDelete ? (
              <span style={{ fontSize: 12, color: "#374151" }}>
                ¿Borrar esta lesión y su evolución?{" "}
                <button type="button" style={{ color: "#94A3B8", marginLeft: 6 }} onClick={() => setConfirmDelete(false)}>No</button>
                <button
                  type="button"
                  style={{ color: "#EF4444", fontWeight: 600, marginLeft: 10 }}
                  onClick={() => deleteInjury(injury.id).then(onDeleted).catch(() => toast.error("No se pudo borrar"))}
                >
                  Sí, borrar
                </button>
              </span>
            ) : (
              <button type="button" style={{ fontSize: 12, color: "#EF4444" }} onClick={() => setConfirmDelete(true)}>
                Borrar lesión (cargada por error)
              </button>
            )}
          </div>
        ) : null}
      </aside>
    </div>
  );
}

/**
 * "Cargar lesión" for one player, from the club's Atletas or a team's roster (medical staff). `memberId` is the club
 * member; we find their TOGO athlete.
 */
export function QuickInjury({ institutionId, memberId, name, onClose, onSaved }: {
  institutionId: string;
  memberId: string;
  name: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [athleteId, setAthleteId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    supabase.from("athletes").select("id").eq("institution_member_id", memberId).maybeSingle()
      .then(({ data }) => setAthleteId((data?.id as string | undefined) ?? null));
  }, [memberId]);
  if (athleteId === undefined) return null;
  if (athleteId === null) {
    toast.error("No encontramos a este jugador en TOGO todavía.");
    onClose();
    return null;
  }
  return (
    <NewInjuryModal
      players={[{ athleteId, name, team: null }]}
      presetAthleteId={athleteId}
      onClose={onClose}
      onSave={async (input) => {
        try {
          await createInjury(institutionId, input);
          toast.success(`Lesión cargada para ${name}. Les avisamos a sus entrenadores.`);
          onSaved?.();
          onClose();
        } catch {
          toast.error("No se pudo cargar la lesión");
        }
      }}
    />
  );
}
