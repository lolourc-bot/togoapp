import { useEffect, useState } from "react";
import { Select } from "@/components/togo/Dropdown";
import { supabase } from "@/lib/supabase";
import { divisionLabel, fetchDivisions, type Division } from "@/lib/divisions";
import { ChevronLeft, ChevronRight, Clock, Edit2, MapPin, Plus, Trash2, X } from "@/components/togo/icons";
import { Av, Field, Modal, ModalFooter, darkBtn, inputStyle, outlineBtn } from "./InstScreens";
import { DAY_ABBR, dayLabel, iso } from "@/lib/gym-classes";
import { fetchInstitutionTeams, type InstitutionTeam } from "@/lib/institution-teams";
import { fetchInstitutionMembers, type InstitutionMember } from "@/lib/institution-members";
import {
  fetchInstitutionPractices,
  createInstitutionPractices,
  updateInstitutionPractice,
  deleteInstitutionPractice,
  type InstitutionPractice,
  type PracticeInput,
} from "@/lib/institution-practices";
import { fetchPracticeAttendance, setPracticeAttendance, markAllPracticeAttendance } from "@/lib/institution-practice-attendance";
import { syncPracticeToGoogleCalendar, deletePracticeFromGoogleCalendar } from "@/lib/google-calendar";

/**
 * Club practices calendar (week view, attendance). Used by the club panel (all teams) and by the coach app
 * (only the teams the coach is in charge of).
 */

/** Notification to every player of a club team (the practice they'll see in their app). */
async function notifyTeamPlayers(institutionTeamId: string, divisionId: string | null, title: string, body: string) {
  const { data: { session } } = await supabase.auth.getSession();
  const me = session?.user.id;
  if (!me) return;
  let q = supabase.from("institution_members").select("id").eq("team_id", institutionTeamId);
  if (divisionId) q = q.eq("division_id", divisionId);
  const { data: members } = await q;
  const memberIds = ((members ?? []) as { id: string }[]).map((m) => m.id);
  if (!memberIds.length) return;
  const { data: athletes } = await supabase.from("athletes").select("id").in("institution_member_id", memberIds);
  const rows = ((athletes ?? []) as { id: string }[]).map((a) => ({ coach_id: me, athlete_id: a.id, audience: "athlete", kind: "practice", title, body }));
  if (rows.length) await supabase.from("notifications").insert(rows);
}

const cardStyle: React.CSSProperties = { background: "#FFFFFF", borderRadius: 14, border: "1px solid #E2E8F0" };

function mondayOf(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const wd = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - wd);
  return copy;
}
function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export const TEAM_COLORS = ["#3B82F6", "#16A34A", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#EC4899", "#D97706"];
export function teamColor(teams: InstitutionTeam[], teamId: string): string {
  const idx = teams.findIndex((t) => t.id === teamId);
  return TEAM_COLORS[idx % TEAM_COLORS.length] ?? "#94A3B8";
}
const PRACTICE_HOURS = Array.from({ length: 15 }, (_, i) => i + 7);
const PRACTICE_SLOT = 56;
const practiceToMin = (t: string) => { const [h = 0, m = 0] = t.split(":").map(Number); return h * 60 + m; };

function PracticeModal({ teams, divisions, initial, defaultDate, onClose, onSave }: {
  teams: InstitutionTeam[]; divisions: Division[]; initial: InstitutionPractice | null; defaultDate: string; onClose: () => void; onSave: (inputs: PracticeInput[], notifyPlayers: boolean) => Promise<void>;
}) {
  const [notifyPlayers, setNotifyPlayers] = useState(true);
  const [divisionId, setDivisionId] = useState<string>(initial?.divisionId ?? "");
  const [teamId, setTeamId] = useState(initial?.teamId ?? teams[0]?.id ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [start, setStart] = useState(initial?.start ?? "18:00");
  const [end, setEnd] = useState(initial?.end ?? "19:30");
  const [place, setPlace] = useState(initial?.place ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [repeat, setRepeat] = useState(false);
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [weeks, setWeeks] = useState(8);
  const [saving, setSaving] = useState(false);

  const ok = teamId && start < end;

  const save = async () => {
    setSaving(true);
    const validDivision = divisions.some((d) => d.id === divisionId && d.teamId === teamId) ? divisionId : null;
    const base: Omit<PracticeInput, "date"> = { teamId, name: name.trim() || null, start, end, place: place.trim() || null, notes: notes.trim() || null, divisionId: validDivision };
    if (initial) { await onSave([{ ...base, date }], notifyPlayers); return; }
    let dates = [date];
    if (repeat && repeatDays.length) {
      const s = new Date(date + "T00:00");
      const limit = addDays(s, weeks * 7 - 1);
      dates = [];
      for (let d = new Date(s); d <= limit; d.setDate(d.getDate() + 1)) {
        if (repeatDays.includes((d.getDay() + 6) % 7)) dates.push(iso(d));
      }
    }
    await onSave(dates.map((d) => ({ ...base, date: d })), notifyPlayers);
  };

  return (
    <Modal
      title={initial ? "Editar práctica" : "Agregar práctica"}
      width={440}
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} ok={saving ? "Guardando…" : "Guardar práctica"} disabled={!ok || saving} onOk={save} />}
    >
      <Field label="Equipo">
        <Select style={inputStyle} value={teamId} onChange={(e) => setTeamId(e.target.value)}>
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </Field>
      {divisions.some((d) => d.teamId === teamId) ? (
        <Field label="Para">
          <Select style={inputStyle} value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
            <option value="">Toda la categoría</option>
            {divisions.filter((d) => d.teamId === teamId).map((d) => <option key={d.id} value={d.id}>División {d.name}</option>)}
          </Select>
        </Field>
      ) : null}
      <Field label="Nombre (opcional)"><input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Partido amistoso" /></Field>
      <Field label="Día"><input type="date" style={inputStyle} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      {!initial ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} id="rep-prac" />
            <label htmlFor="rep-prac" style={{ fontSize: 13, color: "#374151" }}>Repetir semanalmente</label>
          </div>
          {repeat ? (
            <>
              <div style={{ display: "flex", gap: 6 }}>
                {["L", "M", "X", "J", "V", "S", "D"].map((d, i) => {
                  const on = repeatDays.includes(i);
                  return <button key={d} onClick={() => setRepeatDays(on ? repeatDays.filter((x) => x !== i) : [...repeatDays, i])} style={{ width: 32, height: 32, borderRadius: 16, fontSize: 12, fontWeight: 600, background: on ? "#111827" : "#FFF", color: on ? "#FFF" : "#374151", border: on ? "none" : "1px solid #E2E8F0", cursor: "pointer" }}>{d}</button>;
                })}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12, color: "#374151" }}>Durante:</span>
                <input type="number" min={1} style={{ ...inputStyle, width: 70, height: 34 }} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} />
                <span style={{ fontSize: 12, color: "#374151" }}>semanas</span>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Field label="Hora de inicio"><input type="time" style={inputStyle} value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Hora de fin"><input type="time" style={inputStyle} value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
      </div>
      <Field label="Lugar (opcional)"><input style={inputStyle} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Ej. Campo principal, Gimnasio B" /></Field>
      <Field label="Notas (opcional)"><textarea style={{ ...inputStyle, height: 56, padding: 10, resize: "none" }} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#374151", cursor: "pointer" }}>
        <input type="checkbox" checked={notifyPlayers} onChange={(e) => setNotifyPlayers(e.target.checked)} />
        {initial ? "Avisarles a los jugadores del cambio" : "Avisarles a los jugadores con una notificación"}
      </label>
    </Modal>
  );
}

function PracticeDetailPanel({ practice, color, members, onClose, onEdit, onDelete, notify, canWrite }: {
  practice: InstitutionPractice; color: string; members: InstitutionMember[]; onClose: () => void; onEdit: () => void; onDelete: () => void; notify: (m: string) => void; canWrite: boolean;
}) {
  // A division practice is for that division's players; a category one, for everyone in the team.
  const roster = members.filter((m) => m.teamId === practice.teamId && (!practice.divisionId || m.divisionId === practice.divisionId));
  const [attendance, setAttendance] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    fetchPracticeAttendance(practice.id).then((rows) => {
      const map: Record<string, boolean> = {};
      rows.forEach((r) => { map[r.memberId] = r.present; });
      setAttendance(map);
      setLoading(false);
    });
  }, [practice.id]);

  const presentCount = roster.filter((m) => attendance[m.id]).length;
  const toggle = (memberId: string) => {
    const next = !attendance[memberId];
    setAttendance((a) => ({ ...a, [memberId]: next }));
    setPracticeAttendance(practice.id, memberId, next);
  };

  return (
    <aside style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 320, background: "#FFF", borderLeft: "1px solid #E2E8F0", zIndex: 30, display: "flex", flexDirection: "column", boxShadow: "-8px 0 24px rgba(0,0,0,0.08)" }}>
      <div style={{ padding: "18px 20px", borderBottom: "1px solid #E2E8F0", display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ width: 10, height: 10, borderRadius: "50%", background: color }} />
        <span style={{ fontSize: 15, fontWeight: 700, color: "#111827", flex: 1 }}>{practice.teamName}</span>
        {canWrite ? <button aria-label="Editar práctica" onClick={onEdit}><Edit2 size={16} color="#94A3B8" /></button> : null}
        <button aria-label="Cerrar" onClick={onClose}><X size={18} color="#CBD5E1" /></button>
      </div>
      <div style={{ padding: "16px 20px", borderBottom: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: 8 }}>
        {practice.name ? <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{practice.name}</div> : null}
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#374151" }}><Clock size={13} color="#CBD5E1" />{dayLabel(practice.date)} · {practice.start} – {practice.end} hs</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: practice.place ? "#374151" : "#94A3B8", fontStyle: practice.place ? "normal" : "italic" }}><MapPin size={13} color="#CBD5E1" />{practice.place ?? "Sin ubicación"}</div>
        {practice.notes ? <div style={{ fontSize: 12, color: "#94A3B8" }}>{practice.notes}</div> : null}
      </div>
      <div style={{ padding: "0 20px", flex: 1, overflowY: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", padding: "12px 0 8px" }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase" }}>Asistencia</span>
          <span style={{ marginLeft: "auto", fontSize: 11, color: "#374151" }}>{presentCount} / {roster.length}</span>
        </div>
        {loading ? <div style={{ fontSize: 12, color: "#94A3B8" }}>Cargando...</div> : roster.length === 0 ? (
          <div style={{ fontSize: 12, color: "#94A3B8", paddingBottom: 8 }}>Este equipo todavía no tiene atletas asignados.</div>
        ) : roster.map((m) => (
          <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #F8FAFC" }}>
            <Av name={m.fullName} size={26} />
            <span style={{ flex: 1, fontSize: 12, color: "#374151" }}>{m.fullName}</span>
            <button onClick={() => toggle(m.id)} style={{ borderRadius: 6, padding: "2px 8px", fontSize: 10, background: attendance[m.id] ? "#DCFCE7" : "#F1F5F9", color: attendance[m.id] ? "#16A34A" : "#94A3B8" }}>{attendance[m.id] ? "Presente" : "Ausente"}</button>
          </div>
        ))}
        {roster.length > 0 ? (
          <button onClick={() => { markAllPracticeAttendance(practice.id, roster.map((m) => m.id), true).then(() => { const map: Record<string, boolean> = {}; roster.forEach((m) => { map[m.id] = true; }); setAttendance(map); notify(`Asistencia guardada · ${roster.length}/${roster.length}`); }); }} style={{ width: "100%", ...outlineBtn, justifyContent: "center", marginTop: 8 }}>Marcar todos presentes</button>
        ) : null}
      </div>
      <div style={{ padding: "14px 20px", borderTop: "1px solid #E2E8F0" }}>
        {confirmDelete ? (
          <div style={{ fontSize: 12, color: "#374151", textAlign: "center" }}>
            ¿Eliminar esta práctica?
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 6 }}>
              <button onClick={() => setConfirmDelete(false)} style={{ fontSize: 12, color: "#94A3B8" }}>No</button>
              <button onClick={onDelete} style={{ fontSize: 12, color: "#EF4444", fontWeight: 600 }}>Sí, eliminar</button>
            </div>
          </div>
        ) : canWrite ? <button onClick={() => setConfirmDelete(true)} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, width: "100%", border: "1px solid #FEE2E2", borderRadius: 9, height: 36, fontSize: 12, color: "#EF4444", background: "#FFF", cursor: "pointer" }}><Trash2 size={12} />Eliminar práctica</button> : null}
      </div>
    </aside>
  );
}

export function PracticesPanel({ institutionId, notify, canWrite, onlyTeamIds, title = "Calendario de prácticas" }: {
  institutionId: string;
  notify: (m: string) => void;
  canWrite: boolean;
  /** Coach app: only these club teams (the ones the coach is in charge of). */
  onlyTeamIds?: string[];
  title?: string;
}) {
  const [practices, setPractices] = useState<InstitutionPractice[]>([]);
  const [teams, setTeams] = useState<InstitutionTeam[]>([]);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [anchor, setAnchor] = useState(() => new Date());
  const [teamFilter, setTeamFilter] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [modal, setModal] = useState<"new" | InstitutionPractice | null>(null);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const divName = new Map(divisions.map((d) => [d.id, d.name]));

  const load = () => Promise.all([fetchInstitutionPractices(institutionId), fetchInstitutionTeams(institutionId), fetchInstitutionMembers(institutionId)])
    .then(([p, t, m]) => {
      const keep = (teamId: string | null) => !onlyTeamIds || (teamId != null && onlyTeamIds.includes(teamId));
      setPractices(p.filter((x) => keep(x.teamId)));
      setTeams(t.filter((x) => keep(x.id)));
      setMembers(m.filter((x) => keep(x.teamId)));
      fetchDivisions(t.filter((x) => keep(x.id)).map((x) => x.id)).then(setDivisions);
      setLoading(false);
    });
  useEffect(() => { load(); }, [institutionId]);
  useEffect(() => {
    const h = () => { load(); };
    window.addEventListener("togo:institution-changed", h);
    return () => window.removeEventListener("togo:institution-changed", h);
  }, [institutionId]);

  const weekStart = mondayOf(anchor);
  const days = Array.from({ length: 7 }, (_, i) => iso(addDays(weekStart, i)));
  const todayIso = iso(new Date());
  const visible = practices.filter((p) => teamFilter === "all" || p.teamId === teamFilter);
  const open = practices.find((p) => p.id === openId) ?? null;
  const weekPractices = visible.filter((p) => days.includes(p.date));

  return (
    <div>
      <header style={{ padding: "24px 32px 0", display: "flex", alignItems: "center", marginBottom: 20, gap: 8 }}>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: "#111827", flex: 1 }}>{title}</h1>
        <button aria-label="Semana anterior" onClick={() => setAnchor((a) => addDays(a, -7))} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><ChevronLeft size={16} color="#374151" /></button>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#111827", minWidth: 150, textAlign: "center" }}>{dayLabel(days[0]!, false)} – {dayLabel(days[6]!, false)}</span>
        <button aria-label="Semana siguiente" onClick={() => setAnchor((a) => addDays(a, 7))} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><ChevronRight size={16} color="#374151" /></button>
        {canWrite ? <button style={darkBtn} onClick={() => setModal("new")} disabled={teams.length === 0}><Plus size={14} style={{ marginRight: 4 }} />Agregar práctica</button> : null}
      </header>

      {teams.length === 0 ? (
        <div style={{ margin: "0 32px", padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8", ...cardStyle }}>Creá un equipo primero en la sección Equipos para poder agendar prácticas.</div>
      ) : (
        <>
          <div style={{ padding: "0 32px", display: "flex", gap: 8, marginBottom: 16, overflowX: "auto" }}>
            <button onClick={() => setTeamFilter("all")} style={{ border: `1px solid ${teamFilter === "all" ? "#111827" : "#E2E8F0"}`, borderRadius: 20, padding: "6px 14px", fontSize: 12, background: teamFilter === "all" ? "#111827" : "#FFF", color: teamFilter === "all" ? "#FFF" : "#374151", cursor: "pointer", whiteSpace: "nowrap" }}>Todos los equipos</button>
            {teams.map((t) => (
              <button key={t.id} onClick={() => setTeamFilter(t.id)} style={{ border: `1px solid ${teamFilter === t.id ? "#111827" : "#E2E8F0"}`, borderRadius: 20, padding: "6px 14px", fontSize: 12, background: teamFilter === t.id ? "#111827" : "#FFF", color: teamFilter === t.id ? "#FFF" : "#374151", cursor: "pointer", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: teamColor(teams, t.id) }} />{t.name}
              </button>
            ))}
          </div>

          {loading ? (
            <div style={{ margin: "0 32px", padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8", ...cardStyle }}>Cargando...</div>
          ) : (
            <div style={{ ...cardStyle, overflow: "hidden", margin: "0 32px 32px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "56px repeat(7, 1fr)", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                <span />
                {DAY_ABBR.map((d, i) => {
                  const date = days[i]!;
                  return (
                    <div key={d} style={{ padding: "10px 0", textAlign: "center" }}>
                      <div style={{ fontSize: 10, fontWeight: 600, color: "#94A3B8" }}>{d}</div>
                      <div style={{ margin: "4px auto 0", width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, background: date === todayIso ? "#111827" : "transparent", color: date === todayIso ? "#FFF" : "#111827" }}>{Number(date.slice(8))}</div>
                    </div>
                  );
                })}
              </div>
              <div style={{ position: "relative" }}>
                {PRACTICE_HOURS.map((h, hi) => (
                  <div key={h} style={{ display: "grid", gridTemplateColumns: "56px repeat(7, 1fr)", background: hi % 2 ? "#FAFAFA" : "#FFFFFF" }}>
                    <div style={{ fontSize: 10, color: "#CBD5E1", textAlign: "right", paddingRight: 8, paddingTop: 4, borderRight: "1px solid #F1F5F9" }}>{String(h).padStart(2, "0")}:00</div>
                    {days.map((d) => {
                      const starting = visible.filter((p) => p.date === d && Math.floor(practiceToMin(p.start) / 60) === h);
                      const lanes = practiceLanes(visible.filter((p) => p.date === d));
                      return (
                        <div key={d} style={{ height: PRACTICE_SLOT, borderRight: "1px solid #F1F5F9", borderBottom: "1px solid #F8FAFC", position: "relative" }}>
                          {starting.map((p) => {
                            const top = 2 + ((practiceToMin(p.start) % 60) / 60) * PRACTICE_SLOT;
                            const height = Math.max(36, ((practiceToMin(p.end) - practiceToMin(p.start)) / 60) * PRACTICE_SLOT - 4);
                            const c = teamColor(teams, p.teamId);
                            return (
                              <button key={p.id} onClick={() => setOpenId(p.id)} style={{ position: "absolute", top, left: `calc(3px + ${lanes.get(p.id)?.[0] ?? 0} * (100% - 6px) / ${lanes.get(p.id)?.[1] ?? 1})`, width: `calc((100% - 6px) / ${lanes.get(p.id)?.[1] ?? 1} - ${(lanes.get(p.id)?.[1] ?? 1) > 1 ? 2 : 0}px)`, height, zIndex: 2, overflow: "hidden", textAlign: "left", borderRadius: 8, padding: "6px 8px", background: `${c}1A`, border: 0, borderLeft: `3px solid ${c}`, cursor: "pointer", display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: "#111827", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{divisionLabel(p.teamName, divName.get(p.divisionId ?? ""))}</span>
                                {height > 40 ? <span style={{ fontSize: 10, color: c, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.start} – {p.end}</span> : null}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ padding: "0 32px 32px", fontSize: 12, color: "#94A3B8" }}>{weekPractices.length} práctica{weekPractices.length === 1 ? "" : "s"} esta semana</div>
        </>
      )}

      {open ? (
        <PracticeDetailPanel
          practice={open} color={teamColor(teams, open.teamId)} members={members}
          onClose={() => setOpenId(null)} onEdit={() => setModal(open)} canWrite={canWrite}
          onDelete={() => deletePracticeFromGoogleCalendar({ data: { institutionId, practiceId: open.id } }).catch(() => {}).then(() =>
            deleteInstitutionPractice(open.id)).then(() => { notify("Práctica eliminada"); setOpenId(null); load(); })}
          notify={notify}
        />
      ) : null}

      {modal ? (
        <PracticeModal
          teams={teams}
          divisions={divisions}
          initial={modal === "new" ? null : modal}
          defaultDate={iso(new Date())}
          onClose={() => setModal(null)}
          onSave={async (inputs, notifyPlayers) => {
            if (notifyPlayers && inputs[0]) {
              const n = inputs.length;
              const first = inputs[0];
              const when = `${dayLabel(first.date, false)} ${first.start}${first.place ? ` · ${first.place}` : ""}`;
              notifyTeamPlayers(
                first.teamId,
                first.divisionId ?? null,
                modal === "new" ? (n > 1 ? `${n} prácticas nuevas` : "Práctica nueva") : "Cambió una práctica",
                modal === "new" && n > 1 ? `Desde ${when}` : when,
              ).catch(() => {});
            }
            if (modal === "new") {
              const created = await createInstitutionPractices(institutionId, inputs);
              notify(inputs.length > 1 ? `${inputs.length} prácticas creadas` : "Práctica creada");
              created.forEach((p) => syncPracticeToGoogleCalendar({ data: { institutionId, practiceId: p.id } }).catch(() => {}));
            } else {
              await updateInstitutionPractice(modal.id, inputs[0]!);
              notify("Práctica actualizada");
              syncPracticeToGoogleCalendar({ data: { institutionId, practiceId: modal.id } }).catch(() => {});
            }
            setModal(null);
            load();
          }}
        />
      ) : null}
    </div>
  );
}

/** Practices that overlap in time share the day's width side by side: id → [lane, lanes in its overlap group]. */
function practiceLanes(ps: { id: string; start: string; end: string }[]): Map<string, [number, number]> {
  const m = new Map<string, [number, number]>();
  const sorted = [...ps].sort((a, b) => practiceToMin(a.start) - practiceToMin(b.start));
  let group: string[] = [];
  let ends: number[] = [];
  let maxEnd = -1;
  const flush = () => { group.forEach((id) => m.set(id, [m.get(id)![0], ends.length])); group = []; ends = []; };
  for (const p of sorted) {
    const s0 = practiceToMin(p.start);
    if (s0 >= maxEnd) flush();
    let lane = ends.findIndex((e) => e <= s0);
    if (lane < 0) lane = ends.length;
    ends[lane] = practiceToMin(p.end);
    maxEnd = Math.max(maxEnd, practiceToMin(p.end));
    m.set(p.id, [lane, 0]);
    group.push(p.id);
  }
  flush();
  return m;
}
