import { useEffect, useMemo, useState } from "react";
import { Select } from "@/components/togo/Dropdown";
import { toast } from "sonner";
import { CheckCircle, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, Users, X } from "@/components/togo/icons";
import { fetchInstitutionCoaches, type InstitutionCoach } from "@/lib/institution-coaches";
import { fetchInstitutionMembers, type InstitutionMember } from "@/lib/institution-members";
import { iso } from "@/lib/gym-classes";
import {
  WEEKDAYS,
  daysText,
  deleteShift,
  endOf,
  expectedFor,
  fetchAssignments,
  fetchAttendance,
  fetchEvents,
  fetchShifts,
  isoWeekday,
  removeAssignment,
  saveAssignment,
  saveShift,
  setAttendance,
  type Shift,
  type ShiftAssignment,
  type ShiftEvent,
  type ShiftInput,
} from "@/lib/gym-shifts";

const card: React.CSSProperties = { background: "#FFFFFF", borderRadius: 14, border: "1px solid #E2E8F0" };
const input: React.CSSProperties = { width: "100%", height: 40, borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFFFFF", padding: "0 12px", fontSize: 14, color: "#111827", outline: "none" };
const label: React.CSSProperties = { fontSize: 13, fontWeight: 500, color: "#374151" };
const darkBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 14px", borderRadius: 10, border: 0, background: "#111827", color: "#FFFFFF", fontSize: 13, fontWeight: 600, cursor: "pointer" };
const ghostBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, height: 32, padding: "0 12px", borderRadius: 9, border: "1px solid #E2E8F0", background: "#FFFFFF", color: "#111827", fontSize: 12.5, fontWeight: 500, cursor: "pointer" };

const addDaysIso = (d: string, n: number) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return iso(x); };
const prettyDate = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });

function DayToggles({ value, onChange, allowed }: { value: number[]; onChange: (v: number[]) => void; allowed?: number[] }) {
  return (
    <div className="flex" style={{ gap: 6, flexWrap: "wrap" }}>
      {WEEKDAYS.filter((d) => !allowed || allowed.includes(d.n)).map((d) => {
        const on = value.includes(d.n);
        return (
          <button key={d.n} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== d.n) : [...value, d.n])}
            style={{ width: 42, height: 36, borderRadius: 9, cursor: "pointer", fontSize: 12.5, fontWeight: 600,
              border: on ? "1px solid #0272B7" : "1px solid #E2E8F0", background: on ? "#E8F3FA" : "#FFFFFF", color: on ? "#0272B7" : "#64748B" }}>
            {d.label}
          </button>
        );
      })}
    </div>
  );
}

function Dialog({ title, onClose, children, width = 480 }: { title: string; onClose: () => void; children: React.ReactNode; width?: number }) {
  return (
    <>
      <div role="presentation" onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 70 }} />
      <div role="dialog" aria-label={title} className="flex flex-col"
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width, maxWidth: "calc(100vw - 32px)", maxHeight: "90vh", overflowY: "auto", background: "#FFFFFF", borderRadius: 16, padding: 24, zIndex: 71, gap: 16, boxShadow: "0 8px 32px rgba(0,0,0,.14)" }}>
        <div className="flex items-center justify-between">
          <span style={{ fontSize: 16, fontWeight: 600, color: "#111827" }}>{title}</span>
          <button type="button" aria-label="Cerrar" onClick={onClose} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><X size={18} color="#94A3B8" /></button>
        </div>
        {children}
      </div>
    </>
  );
}

/** Gym → Turnos: the fixed shifts, who is in each one, and today's list with attendance. */
export function ShiftsPanel({ institutionId, canWrite, notify }: { institutionId: string; canWrite: boolean; notify: (m: string) => void }) {
  const [shifts, setShifts] = useState<Shift[] | null>(null);
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [coaches, setCoaches] = useState<InstitutionCoach[]>([]);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [view, setView] = useState<"turnos" | "dia">("turnos");
  const [editing, setEditing] = useState<Shift | "new" | null>(null);
  const [people, setPeople] = useState<Shift | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Shift | null>(null);

  const load = async () => {
    const list = await fetchShifts(institutionId);
    setShifts(list);
    setAssignments(await fetchAssignments(list.map((s) => s.id)));
  };
  useEffect(() => {
    void load();
    fetchInstitutionCoaches(institutionId).then(setCoaches);
    fetchInstitutionMembers(institutionId).then(setMembers);
  }, [institutionId]); // eslint-disable-line react-hooks/exhaustive-deps

  const coachName = (id: string | null) => coaches.find((c) => c.id === id)?.fullName ?? null;

  return (
    <div style={{ padding: "24px 32px 40px" }}>
      <header className="flex items-center" style={{ marginBottom: 18, gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "#111827" }}>Turnos</h1>
          <p style={{ fontSize: 13, color: "#94A3B8", marginTop: 4 }}>Horarios fijos: cada socio va siempre en su turno, sin reservar. Si avisa que falta, puede recuperar en otro turno con lugar.</p>
        </div>
        <div className="flex" style={{ border: "1px solid #E2E8F0", borderRadius: 8, overflow: "hidden" }}>
          {([["turnos", "Turnos"], ["dia", "Lista del día"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => setView(k)} style={{ padding: "7px 14px", fontSize: 12.5, fontWeight: 500, border: 0, cursor: "pointer", background: view === k ? "#111827" : "#FFFFFF", color: view === k ? "#FFFFFF" : "#374151" }}>{l}</button>
          ))}
        </div>
        {canWrite && view === "turnos" ? <button type="button" style={darkBtn} onClick={() => setEditing("new")}><Plus size={14} /> Nuevo turno</button> : null}
      </header>

      {shifts === null ? <div style={{ ...card, padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando…</div> : null}

      {shifts && view === "turnos" ? (
        shifts.length === 0 ? (
          <div style={{ ...card, padding: 32, textAlign: "center" }}>
            <p style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>Todavía no hay turnos</p>
            <p style={{ fontSize: 13, color: "#64748B", marginTop: 6 }}>Creá uno, por ejemplo "Musculación · Lun a Vie 17:00 · 15 lugares", y sumale los socios que van siempre ahí.</p>
            {canWrite ? <button type="button" style={{ ...darkBtn, marginTop: 14 }} onClick={() => setEditing("new")}><Plus size={14} /> Nuevo turno</button> : null}
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14 }}>
            {shifts.map((s) => {
              const n = assignments.filter((a) => a.shiftId === s.id).length;
              const coach = coachName(s.coachId);
              return (
                <div key={s.id} style={{ ...card, padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div className="flex items-start justify-between" style={{ gap: 8 }}>
                    <div className="flex flex-col" style={{ minWidth: 0 }}>
                      <span style={{ fontSize: 20, fontWeight: 700, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{s.start} <span style={{ fontSize: 13, color: "#94A3B8", fontWeight: 500 }}>a {endOf(s.start, s.durationMinutes)}</span></span>
                      <span className="truncate" style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>{s.name}</span>
                    </div>
                    {canWrite ? (
                      <div className="flex" style={{ gap: 4 }}>
                        <button type="button" aria-label="Editar turno" onClick={() => setEditing(s)} style={{ background: "none", border: 0, cursor: "pointer", padding: 4 }}><Pencil size={14} color="#94A3B8" /></button>
                        <button type="button" aria-label="Borrar turno" onClick={() => setConfirmDelete(s)} style={{ background: "none", border: 0, cursor: "pointer", padding: 4 }}><Trash2 size={14} color="#94A3B8" /></button>
                      </div>
                    ) : null}
                  </div>
                  <div className="flex" style={{ gap: 4, flexWrap: "wrap" }}>
                    {WEEKDAYS.map((d) => (
                      <span key={d.n} style={{ width: 26, height: 24, borderRadius: 6, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600,
                        background: s.weekdays.includes(d.n) ? "#E8F3FA" : "#F8FAFC", color: s.weekdays.includes(d.n) ? "#0272B7" : "#CBD5E1" }}>{d.short}</span>
                    ))}
                  </div>
                  <span style={{ fontSize: 12.5, color: "#64748B" }}>{s.capacity} lugares{coach ? ` · ${coach}` : ""}</span>
                  <button type="button" onClick={() => setPeople(s)} style={{ ...ghostBtn, justifyContent: "center", height: 36 }}>
                    <Users size={14} /> {n === 0 ? "Sumar socios" : `${n} ${n === 1 ? "socio" : "socios"} en este turno`}
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {shifts && view === "dia" ? <DayList shifts={shifts} assignments={assignments} members={members} coachName={coachName} /> : null}

      {editing ? (
        <ShiftForm
          initial={editing === "new" ? null : editing}
          coaches={coaches}
          onClose={() => setEditing(null)}
          onSave={async (inputData) => {
            await saveShift(institutionId, inputData, editing === "new" ? undefined : editing.id);
            notify(editing === "new" ? "Turno creado ✓" : "Turno actualizado ✓");
            setEditing(null);
            await load();
          }}
        />
      ) : null}

      {people ? (
        <ShiftPeople
          shift={people}
          canWrite={canWrite}
          assignments={assignments.filter((a) => a.shiftId === people.id)}
          members={members.filter((m) => m.status === "active")}
          onClose={() => setPeople(null)}
          onChanged={load}
        />
      ) : null}

      {confirmDelete ? (
        <Dialog title={`¿Borrar el turno de las ${confirmDelete.start}?`} onClose={() => setConfirmDelete(null)} width={420}>
          <p style={{ fontSize: 13, color: "#64748B", lineHeight: 1.5 }}>Se borra "{confirmDelete.name}" con sus socios asignados, avisos y asistencias. Los socios no se borran del gimnasio. No se puede deshacer.</p>
          <div className="flex justify-end" style={{ gap: 8 }}>
            <button type="button" style={ghostBtn} onClick={() => setConfirmDelete(null)}>Cancelar</button>
            <button type="button" style={{ ...darkBtn, background: "#DC2626" }}
              onClick={async () => {
                try { await deleteShift(confirmDelete.id); notify("Turno borrado"); setConfirmDelete(null); await load(); }
                catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo borrar"); }
              }}>Borrar</button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

function ShiftForm({ initial, coaches, onClose, onSave }: { initial: Shift | null; coaches: InstitutionCoach[]; onClose: () => void; onSave: (s: ShiftInput) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [weekdays, setWeekdays] = useState<number[]>(initial?.weekdays ?? [1, 2, 3, 4, 5]);
  const [start, setStart] = useState(initial?.start ?? "17:00");
  const [duration, setDuration] = useState(String(initial?.durationMinutes ?? 60));
  const [capacity, setCapacity] = useState(String(initial?.capacity ?? 15));
  const [coachId, setCoachId] = useState<string>(initial?.coachId ?? "");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) { toast.error("Poné un nombre, por ejemplo Musculación"); return; }
    if (weekdays.length === 0) { toast.error("Elegí al menos un día"); return; }
    if (!/^\d{2}:\d{2}$/.test(start)) { toast.error("Elegí la hora"); return; }
    setBusy(true);
    try {
      await onSave({ name, weekdays, start, durationMinutes: Math.max(15, Number(duration) || 60), capacity: Math.max(1, Number(capacity) || 1), coachId: coachId || null });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={initial ? "Editar turno" : "Nuevo turno"} onClose={onClose}>
      <div className="flex flex-col" style={{ gap: 6 }}>
        <label style={label} htmlFor="sh-name">Nombre</label>
        <input id="sh-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Musculación, Funcional" style={input} />
      </div>
      <div className="flex flex-col" style={{ gap: 6 }}>
        <span style={label}>Días que se da</span>
        <DayToggles value={weekdays} onChange={setWeekdays} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="sh-start">Hora</label>
          <input id="sh-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} style={input} />
        </div>
        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="sh-dur">Duración (min)</label>
          <input id="sh-dur" type="number" min={15} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} style={input} />
        </div>
        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="sh-cap">Lugares</label>
          <input id="sh-cap" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} style={input} />
        </div>
      </div>
      <div className="flex flex-col" style={{ gap: 6 }}>
        <label style={label} htmlFor="sh-coach">Entrenador/a (opcional)</label>
        <Select id="sh-coach" value={coachId} onChange={(e) => setCoachId(e.target.value)} style={{ ...input, cursor: "pointer" }}>
          <option value="">Sin asignar</option>
          {coaches.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
        </Select>
      </div>
      <div className="flex justify-end" style={{ gap: 8 }}>
        <button type="button" style={ghostBtn} onClick={onClose}>Cancelar</button>
        <button type="button" style={darkBtn} disabled={busy} onClick={() => void submit()}>{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </Dialog>
  );
}

function ShiftPeople({ shift, canWrite, assignments, members, onClose, onChanged }: {
  shift: Shift; canWrite: boolean; assignments: ShiftAssignment[]; members: InstitutionMember[]; onClose: () => void; onChanged: () => Promise<void>;
}) {
  const [memberId, setMemberId] = useState("");
  const [mode, setMode] = useState<"fixed" | "weekly">("fixed");
  const [days, setDays] = useState<number[]>(shift.weekdays);
  const [times, setTimes] = useState(Math.min(3, shift.weekdays.length));
  const [busy, setBusy] = useState(false);
  const free = members.filter((m) => !assignments.some((a) => a.memberId === m.id));
  const fixedPerDay = (d: number) => assignments.filter((a) => a.mode === "fixed" && a.days.includes(d)).length;

  const add = async () => {
    if (!memberId) { toast.error("Elegí un socio"); return; }
    if (mode === "fixed" && days.length === 0) { toast.error("Elegí al menos un día"); return; }
    setBusy(true);
    try {
      await saveAssignment(shift.id, memberId, mode, days, times);
      setMemberId("");
      await onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo sumar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog title={`${shift.name} · ${shift.start}`} onClose={onClose} width={560}>
      <div className="flex" style={{ gap: 6, flexWrap: "wrap" }}>
        {shift.weekdays.map((d) => {
          const n = fixedPerDay(d);
          return (
            <span key={d} style={{ fontSize: 12, borderRadius: 8, padding: "4px 8px", background: n >= shift.capacity ? "#FEE2E2" : "#F1F5F9", color: n >= shift.capacity ? "#B91C1C" : "#374151" }}>
              {WEEKDAYS[d - 1]!.label}: {n}/{shift.capacity} fijos
            </span>
          );
        })}
      </div>

      <div className="flex flex-col" style={{ gap: 6 }}>
        {assignments.length === 0 ? <p style={{ fontSize: 13, color: "#64748B" }}>Todavía no hay socios en este turno.</p> : null}
        {assignments.map((a) => (
          <div key={a.id} className="flex items-center" style={{ gap: 10, padding: "8px 10px", borderRadius: 10, background: "#F8FAFC" }}>
            <span style={{ flex: 1, fontSize: 13.5, fontWeight: 600, color: "#111827" }}>{a.memberName}</span>
            <span style={{ fontSize: 12, color: "#64748B" }}>{a.mode === "fixed" ? daysText(a.days) : `${a.timesPerWeek} ${a.timesPerWeek === 1 ? "vez" : "veces"} por semana`}</span>
            {canWrite ? (
              <button type="button" aria-label={`Quitar a ${a.memberName}`} onClick={async () => { try { await removeAssignment(a.id); await onChanged(); } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo quitar"); } }}
                style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><X size={14} color="#94A3B8" /></button>
            ) : null}
          </div>
        ))}
      </div>

      {canWrite ? (
        <div className="flex flex-col" style={{ gap: 10, borderTop: "1px solid #EEF2F6", paddingTop: 14 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Sumar un socio</span>
          <Select aria-label="Socio" value={memberId} onChange={(e) => setMemberId(e.target.value)} style={{ ...input, cursor: "pointer" }}>
            <option value="">{free.length ? "Elegí un socio…" : "Todos los socios ya están en este turno"}</option>
            {free.map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
          </Select>
          <div className="flex" style={{ gap: 14, flexWrap: "wrap" }}>
            <label className="flex items-center" style={{ gap: 6, fontSize: 13, cursor: "pointer" }}><input type="radio" name="sh-mode" checked={mode === "fixed"} onChange={() => setMode("fixed")} /> Días fijos</label>
            <label className="flex items-center" style={{ gap: 6, fontSize: 13, cursor: "pointer" }}><input type="radio" name="sh-mode" checked={mode === "weekly"} onChange={() => setMode("weekly")} /> Veces por semana (elige los días)</label>
          </div>
          {mode === "fixed" ? (
            <DayToggles value={days} onChange={setDays} allowed={shift.weekdays} />
          ) : (
            <div className="flex items-center" style={{ gap: 8 }}>
              <Select aria-label="Veces por semana" value={times} onChange={(e) => setTimes(Number(e.target.value))} style={{ ...input, width: 90, cursor: "pointer" }}>
                {Array.from({ length: shift.weekdays.length }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
              <span style={{ fontSize: 13, color: "#64748B" }}>{times === 1 ? "vez" : "veces"} por semana. Elige los días desde su app.</span>
            </div>
          )}
          <div className="flex justify-end">
            <button type="button" style={darkBtn} disabled={busy || !memberId} onClick={() => void add()}><Plus size={14} /> Sumar al turno</button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

/** The day's list: who comes to each shift, who said they won't, and attendance. */
function DayList({ shifts, assignments, members, coachName }: { shifts: Shift[]; assignments: ShiftAssignment[]; members: InstitutionMember[]; coachName: (id: string | null) => string | null }) {
  const [date, setDate] = useState(() => iso(new Date()));
  const [events, setEvents] = useState<ShiftEvent[]>([]);
  const [present, setPresent] = useState<Record<string, boolean>>({});
  const todays = useMemo(() => shifts.filter((s) => s.active && s.weekdays.includes(isoWeekday(date))).sort((a, b) => a.start.localeCompare(b.start)), [shifts, date]);
  const names = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m.fullName])), [members]);

  useEffect(() => {
    const ids = todays.map((s) => s.id);
    void fetchEvents(ids, date, date).then(setEvents);
    void fetchAttendance(ids, date).then(setPresent);
  }, [date, todays]);

  const toggle = async (shiftId: string, memberId: string) => {
    const key = `${shiftId}|${memberId}`;
    const next = !present[key];
    setPresent((p) => ({ ...p, [key]: next }));
    try { await setAttendance(shiftId, memberId, date, next); }
    catch (e) { setPresent((p) => ({ ...p, [key]: !next })); toast.error(e instanceof Error ? e.message : "No se pudo guardar"); }
  };

  return (
    <div className="flex flex-col" style={{ gap: 14 }}>
      <div className="flex items-center" style={{ gap: 8 }}>
        <button type="button" aria-label="Día anterior" onClick={() => setDate((d) => addDaysIso(d, -1))} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><ChevronLeft size={16} color="#374151" /></button>
        <span style={{ fontSize: 15, fontWeight: 600, color: "#111827", textTransform: "capitalize", minWidth: 230 }}>{prettyDate(date)}</span>
        <button type="button" aria-label="Día siguiente" onClick={() => setDate((d) => addDaysIso(d, 1))} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><ChevronRight size={16} color="#374151" /></button>
        {date !== iso(new Date()) ? <button type="button" style={ghostBtn} onClick={() => setDate(iso(new Date()))}>Hoy</button> : null}
      </div>
      {todays.length === 0 ? <div style={{ ...card, padding: 24, fontSize: 13, color: "#64748B" }}>No hay turnos este día.</div> : null}
      {todays.map((s) => {
        const { going, notGoing } = expectedFor(s, date, assignments, events, names);
        const coach = coachName(s.coachId);
        const full = going.length >= s.capacity;
        return (
          <div key={s.id} style={{ ...card, padding: 16 }}>
            <div className="flex items-center" style={{ gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: "#111827", fontVariantNumeric: "tabular-nums" }}>{s.start}</span>
              <span style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>{s.name}</span>
              {coach ? <span style={{ fontSize: 12.5, color: "#64748B" }}>· {coach}</span> : null}
              <span style={{ flex: 1 }} />
              <span style={{ fontSize: 12, fontWeight: 600, borderRadius: 999, padding: "3px 10px", background: full ? "#FEE2E2" : "#E8F3FA", color: full ? "#B91C1C" : "#0272B7" }}>{going.length}/{s.capacity}</span>
            </div>
            {going.length === 0 ? <p style={{ fontSize: 13, color: "#64748B" }}>Nadie anotado para este día.</p> : null}
            <div className="flex flex-col" style={{ gap: 4 }}>
              {going.map((g) => {
                const on = !!present[`${s.id}|${g.memberId}`];
                return (
                  <button key={g.memberId} type="button" onClick={() => void toggle(s.id, g.memberId)}
                    className="flex items-center" style={{ gap: 10, padding: "8px 10px", borderRadius: 10, border: 0, cursor: "pointer", textAlign: "left", background: on ? "#F0FDF4" : "#F8FAFC" }}>
                    {on ? <CheckCircle size={18} color="#16A34A" /> : <span style={{ width: 18, height: 18, borderRadius: "50%", border: "2px solid #CBD5E1", flexShrink: 0 }} />}
                    <span style={{ flex: 1, fontSize: 13.5, fontWeight: 500, color: "#111827" }}>{g.name}</span>
                    {g.tag ? <span style={{ fontSize: 11, fontWeight: 600, color: "#0272B7", background: "#E8F3FA", borderRadius: 999, padding: "2px 8px" }}>{g.tag}</span> : null}
                  </button>
                );
              })}
            </div>
            {notGoing.length ? <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 8 }}>Avisaron que no vienen: {notGoing.map((n) => n.name).join(", ")}</p> : null}
          </div>
        );
      })}
      <p style={{ fontSize: 12, color: "#94A3B8" }}>Tocá a cada socio para marcar que vino.</p>
    </div>
  );
}

/* ── Member's app: "Mi turno" ── */

const shortDate = (d: string) => {
  const x = new Date(d + "T12:00:00");
  const today = iso(new Date());
  if (d === today) return "Hoy";
  if (d === addDaysIso(today, 1)) return "Mañana";
  return x.toLocaleDateString("es-AR", { weekday: "short", day: "numeric" }).replace(".", "");
};
const mondayOfIso = (d: string) => addDaysIso(d, -(isoWeekday(d) - 1));

/**
 * The member's fixed shift: their next days (with "no voy"), the days to pick if they go N times a week, and
 * make-ups in another shift with room. Renders nothing when the gym doesn't use shifts.
 */
export function MyShifts({ memberId, institutionId }: { memberId: string; institutionId: string }) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [mine, setMine] = useState<ShiftAssignment[]>([]);
  const [events, setEvents] = useState<ShiftEvent[]>([]);
  const [occ, setOcc] = useState<Record<string, { taken: number; capacity: number }>>({});
  const [credits, setCredits] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [makeupOpen, setMakeupOpen] = useState(false);
  const today = iso(new Date());
  const until = addDaysIso(today, 13);

  const load = async () => {
    const { fetchMyAssignments, fetchMyEvents, fetchOccupancy, myMakeupCredits } = await import("@/lib/gym-shifts");
    const [sh, a, ev, oc, cr] = await Promise.all([
      fetchShifts(institutionId), fetchMyAssignments(memberId), fetchMyEvents(memberId, mondayOfIso(today), until),
      fetchOccupancy(institutionId, today, until), myMakeupCredits(institutionId),
    ]);
    setShifts(sh.filter((s) => s.active)); setMine(a); setEvents(ev); setOcc(oc); setCredits(cr); setLoaded(true);
  };
  useEffect(() => { void load(); }, [memberId, institutionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!loaded || shifts.length === 0 || (mine.length === 0 && credits === 0)) return null;

  const shiftOf = (id: string) => shifts.find((s) => s.id === id);
  const dates = Array.from({ length: 14 }, (_, i) => addDaysIso(today, i));
  const has = (shiftId: string, date: string, kind: ShiftEvent["kind"]) => events.some((e) => e.shiftId === shiftId && e.date === date && e.kind === kind);
  const room = (shiftId: string, date: string) => { const o = occ[`${shiftId}|${date}`]; return o ? o.capacity - o.taken : 0; };

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast.success(ok); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo"); }
    finally { setBusy(null); }
  };

  const run = async (kind: "absent" | "present" | "book" | "unbook", shiftId: string, date: string) => {
    const lib = await import("@/lib/gym-shifts");
    if (kind === "absent") return act(shiftId + date, () => lib.setAbsent(shiftId, date, true), "Listo, avisamos que no vas. Podés recuperar en otro turno con lugar.");
    if (kind === "present") return act(shiftId + date, () => lib.setAbsent(shiftId, date, false), "¡Te esperamos!");
    if (kind === "book") return act(shiftId + date, () => lib.bookShift(shiftId, date), "Reservado ✓");
    return act(shiftId + date, () => lib.unbookShift(shiftId, date), "Cancelado");
  };

  const rowStyle: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, background: "#FFFFFF", border: "1px solid #E2E8F0" };
  const smallBtn = (primary = false): React.CSSProperties => ({ height: 32, padding: "0 12px", borderRadius: 9, fontSize: 12.5, fontWeight: 600, cursor: "pointer", border: primary ? 0 : "1px solid #E2E8F0", background: primary ? "#111827" : "#FFFFFF", color: primary ? "#FFFFFF" : "#374151", whiteSpace: "nowrap" });

  // Fixed days in the next week, weekly picks and make-ups already booked.
  const fixedRows = mine.filter((a) => a.mode === "fixed").flatMap((a) => {
    const s = shiftOf(a.shiftId);
    if (!s) return [];
    return dates.slice(0, 7).filter((d) => a.days.includes(isoWeekday(d)) && s.weekdays.includes(isoWeekday(d))).map((d) => ({ s, d }));
  }).sort((x, y) => (x.d + x.s.start).localeCompare(y.d + y.s.start));
  const booked = events.filter((e) => (e.kind === "makeup" || e.kind === "booked") && e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const weekly = mine.filter((a) => a.mode === "weekly");
  const myFixedDay = (shiftId: string, d: string) => mine.some((a) => a.shiftId === shiftId && a.mode === "fixed" && a.days.includes(isoWeekday(d)));
  const makeupOptions = dates.flatMap((d) => shifts.filter((s) => s.weekdays.includes(isoWeekday(d)) && !myFixedDay(s.id, d) && !has(s.id, d, "makeup") && !has(s.id, d, "booked") && room(s.id, d) > 0 && !(d === today && s.start <= new Date().toTimeString().slice(0, 5))).map((s) => ({ s, d })));

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10, padding: "4px 20px 16px" }}>
      <div className="flex items-center justify-between">
        <span style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Mi turno</span>
        {credits > 0 ? (
          <button type="button" onClick={() => setMakeupOpen(true)} style={{ ...smallBtn(true), background: "#0272B7" }}>Recuperar ({credits})</button>
        ) : null}
      </div>

      {fixedRows.map(({ s, d }) => {
        const absent = has(s.id, d, "absent");
        return (
          <div key={s.id + d} style={{ ...rowStyle, opacity: absent ? 0.7 : 1 }}>
            <div className="flex flex-col" style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "#111827", textTransform: "capitalize" }}>{shortDate(d)} · {s.start}</span>
              <span style={{ fontSize: 12, color: absent ? "#B45309" : "#64748B" }}>{absent ? "Avisaste que no vas" : s.name}</span>
            </div>
            {absent ? (
              <button type="button" disabled={busy === s.id + d} onClick={() => void run("present", s.id, d)} style={smallBtn()}>Voy igual</button>
            ) : (
              <button type="button" disabled={busy === s.id + d} onClick={() => void run("absent", s.id, d)} style={smallBtn()}>No voy</button>
            )}
          </div>
        );
      })}

      {weekly.map((a) => {
        const s = shiftOf(a.shiftId);
        if (!s) return null;
        const weeks = [mondayOfIso(today), addDaysIso(mondayOfIso(today), 7)];
        return weeks.map((monday, wi) => {
          const weekDates = Array.from({ length: 7 }, (_, i) => addDaysIso(monday, i)).filter((d) => d >= today && s.weekdays.includes(isoWeekday(d)));
          if (weekDates.length === 0) return null;
          const picked = events.filter((e) => e.shiftId === s.id && e.kind === "booked" && e.date >= monday && e.date <= addDaysIso(monday, 6)).length;
          return (
            <div key={a.id + monday} style={{ ...rowStyle, flexDirection: "column", alignItems: "stretch", gap: 8 }}>
              <div className="flex items-center justify-between">
                <span style={{ fontSize: 13.5, fontWeight: 600, color: "#111827" }}>{s.name} · {s.start}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: picked >= a.timesPerWeek ? "#16A34A" : "#B45309" }}>{wi === 0 ? "Esta semana" : "Próxima"}: {picked}/{a.timesPerWeek}</span>
              </div>
              <div className="flex" style={{ gap: 6, flexWrap: "wrap" }}>
                {weekDates.map((d) => {
                  const mineDay = has(s.id, d, "booked");
                  const full = room(s.id, d) <= 0;
                  const disabled = busy === s.id + d || (!mineDay && (full || picked >= a.timesPerWeek));
                  return (
                    <button key={d} type="button" disabled={disabled} onClick={() => void run(mineDay ? "unbook" : "book", s.id, d)}
                      style={{ height: 34, padding: "0 10px", borderRadius: 9, fontSize: 12, fontWeight: 600, cursor: disabled ? "default" : "pointer", textTransform: "capitalize",
                        border: mineDay ? "1px solid #0272B7" : "1px solid #E2E8F0", background: mineDay ? "#E8F3FA" : "#FFFFFF", color: mineDay ? "#0272B7" : full ? "#CBD5E1" : "#374151", opacity: disabled && !mineDay ? 0.6 : 1 }}>
                      {mineDay ? "✓ " : ""}{shortDate(d)}{full && !mineDay ? " · lleno" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        });
      })}

      {booked.filter((e) => e.kind === "makeup").map((e) => {
        const s = shiftOf(e.shiftId);
        if (!s) return null;
        return (
          <div key={"mk" + e.shiftId + e.date} style={rowStyle}>
            <div className="flex flex-col" style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: "#111827", textTransform: "capitalize" }}>{shortDate(e.date)} · {s.start}</span>
              <span style={{ fontSize: 12, color: "#0272B7" }}>Recuperás en {s.name}</span>
            </div>
            <button type="button" disabled={busy === s.id + e.date} onClick={() => void run("unbook", s.id, e.date)} style={smallBtn()}>Cancelar</button>
          </div>
        );
      })}

      {makeupOpen ? (
        <>
          <div role="presentation" onClick={() => setMakeupOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 70 }} />
          <div role="dialog" aria-label="Recuperar una clase" style={{ position: "fixed", left: 0, right: 0, bottom: 0, maxHeight: "75vh", overflowY: "auto", background: "#FFFFFF", borderRadius: "20px 20px 0 0", padding: "20px 20px calc(env(safe-area-inset-bottom, 0px) + 20px)", zIndex: 71, display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="flex items-center justify-between">
              <span style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>Recuperar una clase</span>
              <button type="button" aria-label="Cerrar" onClick={() => setMakeupOpen(false)} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><X size={18} color="#94A3B8" /></button>
            </div>
            <p style={{ fontSize: 12.5, color: "#64748B" }}>Te {credits === 1 ? "queda 1 clase" : `quedan ${credits} clases`} para recuperar. Elegí un turno con lugar:</p>
            {makeupOptions.length === 0 ? <p style={{ fontSize: 13, color: "#64748B" }}>No hay turnos con lugar en las próximas dos semanas.</p> : null}
            {makeupOptions.slice(0, 40).map(({ s, d }) => (
              <div key={s.id + d} style={rowStyle}>
                <div className="flex flex-col" style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: "#111827", textTransform: "capitalize" }}>{shortDate(d)} · {s.start}</span>
                  <span style={{ fontSize: 12, color: "#64748B" }}>{s.name} · {room(s.id, d)} {room(s.id, d) === 1 ? "lugar" : "lugares"}</span>
                </div>
                <button type="button" disabled={busy === s.id + d} onClick={() => { void run("book", s.id, d).then(() => setMakeupOpen(false)); }} style={smallBtn(true)}>Recuperar</button>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
