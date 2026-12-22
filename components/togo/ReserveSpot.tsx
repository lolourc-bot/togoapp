import { useEffect, useMemo, useState } from "react";
import { Dropdown } from "@/components/togo/Dropdown";
import { WEEKDAYS, daysText, fetchAssignments, fetchShifts, saveAssignment, type Shift, type ShiftAssignment } from "@/lib/gym-shifts";
import { fetchInstitutionClasses, type InstitutionClass } from "@/lib/institution-classes";
import { createClassBooking, fetchClassOccupancyBulk } from "@/lib/institution-class-bookings";
import { iso } from "@/lib/gym-classes";

/**
 * "Reservarle lugar" when a gym adds a member: put them in a fixed shift (fixed days or N times a week) and/or book
 * their spot in the upcoming classes of the repeating classes they'll attend.
 */
export type Reservation = {
  shift: { shiftId: string; mode: "fixed" | "weekly"; days: number[]; timesPerWeek: number } | null;
  /** Keys of repeating classes (series id, or name|weekday|time for older classes). */
  classKeys: string[];
};

export const EMPTY_RESERVATION: Reservation = { shift: null, classKeys: [] };

const SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const groupKey = (c: InstitutionClass) => c.seriesId ?? `${c.name}|${new Date(c.date + "T12:00").getDay()}|${c.start}`;

type ClassGroup = { key: string; label: string; classes: InstitutionClass[] };

function groupsOf(classes: InstitutionClass[]): ClassGroup[] {
  const today = iso(new Date());
  const map = new Map<string, InstitutionClass[]>();
  for (const c of classes) if (c.date >= today) map.set(groupKey(c), [...(map.get(groupKey(c)) ?? []), c]);
  return [...map.entries()]
    .filter(([, cs]) => cs.length > 1) // repeating ones; a single class is booked from Clases
    .map(([key, cs]) => {
      const days = [...new Set(cs.map((c) => new Date(c.date + "T12:00").getDay()))].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      return { key, classes: cs, label: `${cs[0]!.name} · ${days.map((d) => SHORT[d]).join(", ")} ${cs[0]!.start}` };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
}

export function ReserveSpotPicker({ institutionId, value, onChange }: { institutionId: string; value: Reservation; onChange: (r: Reservation) => void }) {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [classes, setClasses] = useState<InstitutionClass[]>([]);
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [occ, setOcc] = useState<Record<string, { confirmed: number; waitlisted: number }>>({});
  const [open, setOpen] = useState(false);
  useEffect(() => {
    fetchShifts(institutionId).then(async (s) => {
      const active = s.filter((x) => x.active);
      setShifts(active);
      setAssignments(await fetchAssignments(active.map((x) => x.id)));
    }).catch(() => {});
    fetchInstitutionClasses(institutionId).then(async (cl) => {
      setClasses(cl);
      const today = iso(new Date());
      setOcc(await fetchClassOccupancyBulk(cl.filter((c) => c.date >= today).map((c) => c.id)));
    }).catch(() => {});
  }, [institutionId]);
  /** Free spots of a shift on a weekday: capacity minus the members who go that day every week. */
  const shiftFree = (s: Shift, day: number) => s.capacity - assignments.filter((a) => a.shiftId === s.id && a.mode === "fixed" && a.days.includes(day)).length;
  const shiftFreeMin = (s: Shift) => Math.min(...s.weekdays.map((d) => shiftFree(s, d)));
  /** Free spots in the next class of a repeating class. */
  const groupFree = (g: ClassGroup) => {
    const next = [...g.classes].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];
    return next ? { free: next.capacity - (occ[next.id]?.confirmed ?? 0), capacity: next.capacity } : null;
  };
  const freeText = (free: number, cap: number) => (free <= 0 ? "completo" : `${free} de ${cap} libres`);
  const groups = useMemo(() => groupsOf(classes), [classes]);
  const shift = value.shift ? shifts.find((s) => s.id === value.shift!.shiftId) ?? null : null;
  if (!shifts.length && !groups.length) return null;

  const chip = (on: boolean): React.CSSProperties => ({ height: 32, padding: "0 12px", borderRadius: 8, fontSize: 12.5, cursor: "pointer", border: on ? "none" : "1px solid #E2E8F0", background: on ? "#111827" : "#FFF", color: on ? "#FFF" : "#374151", fontWeight: on ? 600 : 500 });

  if (!open && !value.shift && !value.classKeys.length) {
    return (
      <button type="button" onClick={() => setOpen(true)} style={{ alignSelf: "flex-start", fontSize: 13, fontWeight: 600, color: "#0272B7", background: "none", border: 0, cursor: "pointer", padding: 0 }}>
        + Reservarle lugar (turno fijo o clases)
      </button>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, border: "1px solid #E2E8F0", borderRadius: 12, padding: 14, background: "#F8FAFC" }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Reservarle lugar</span>

      {shifts.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 12, color: "#64748B" }}>Turno fijo</span>
          <Dropdown
            value={value.shift?.shiftId ?? ""}
            placeholder="Sin turno fijo"
            options={[{ value: "", label: "Sin turno fijo" }, ...shifts.map((s) => ({ value: s.id, label: `${s.name} · ${daysText(s.weekdays)} ${s.start} · ${freeText(shiftFreeMin(s), s.capacity)}` }))]}
            onChange={(id) => {
              const s = shifts.find((x) => x.id === id);
              onChange({ ...value, shift: s ? { shiftId: s.id, mode: "fixed", days: [...s.weekdays], timesPerWeek: Math.min(3, s.weekdays.length) } : null });
            }}
          />
          {shift && value.shift ? (
            <>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" style={chip(value.shift.mode === "fixed")} onClick={() => onChange({ ...value, shift: { ...value.shift!, mode: "fixed" } })}>Días fijos</button>
                <button type="button" style={chip(value.shift.mode === "weekly")} onClick={() => onChange({ ...value, shift: { ...value.shift!, mode: "weekly" } })}>Veces por semana</button>
              </div>
              {value.shift.mode === "fixed" ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {WEEKDAYS.filter((d) => shift.weekdays.includes(d.n)).map((d) => {
                    const on = value.shift!.days.includes(d.n);
                    const free = shiftFree(shift, d.n);
                    return (
                      <button key={d.n} type="button" style={{ ...chip(on), height: 40, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.15, whiteSpace: "nowrap" }} onClick={() => onChange({ ...value, shift: { ...value.shift!, days: on ? value.shift!.days.filter((x) => x !== d.n) : [...value.shift!.days, d.n] } })}>
                        {d.label}
                        <span style={{ fontSize: 10, fontWeight: 500, color: on ? "#CBD5E1" : free <= 0 ? "#DC2626" : "#94A3B8" }}>{free <= 0 ? "completo" : `${free} libres`}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  {Array.from({ length: shift.weekdays.length }, (_, i) => i + 1).map((n) => (
                    <button key={n} type="button" style={chip(value.shift!.timesPerWeek === n)} onClick={() => onChange({ ...value, shift: { ...value.shift!, timesPerWeek: n } })}>{n}</button>
                  ))}
                  <span style={{ fontSize: 12, color: "#64748B" }}>por semana · elige los días desde su app</span>
                </div>
              )}
            </>
          ) : null}
        </div>
      ) : null}

      {groups.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 12, color: "#64748B" }}>Clases que se repiten (le reserva las próximas)</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 180, overflowY: "auto" }}>
            {groups.map((g) => {
              const on = value.classKeys.includes(g.key);
              return (
                <label key={g.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#111827", cursor: "pointer" }}>
                  <input type="checkbox" checked={on} onChange={() => onChange({ ...value, classKeys: on ? value.classKeys.filter((k) => k !== g.key) : [...value.classKeys, g.key] })} />
                  <span style={{ flex: 1 }}>{g.label}</span>
                  {(() => {
                    const f = groupFree(g);
                    return f ? <span style={{ fontSize: 11, fontWeight: 600, whiteSpace: "nowrap", color: f.free <= 0 ? "#DC2626" : f.free <= 3 ? "#D97706" : "#16A34A" }}>{freeText(f.free, f.capacity)}</span> : null;
                  })()}
                  <span style={{ fontSize: 11, color: "#94A3B8", whiteSpace: "nowrap" }}>{g.classes.length} clases</span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Applies the reservation to a member just created. Returns a short summary for the toast. */
export async function applyReservation(institutionId: string, memberId: string, r: Reservation): Promise<string | null> {
  const parts: string[] = [];
  if (r.shift && (r.shift.mode === "weekly" || r.shift.days.length)) {
    await saveAssignment(r.shift.shiftId, memberId, r.shift.mode, r.shift.days, r.shift.timesPerWeek);
    parts.push("turno fijo");
  }
  if (r.classKeys.length) {
    const classes = await fetchInstitutionClasses(institutionId);
    const today = iso(new Date());
    const chosen = classes.filter((c) => c.date >= today && r.classKeys.includes(groupKey(c)));
    const occ = await fetchClassOccupancyBulk(chosen.map((c) => c.id));
    let n = 0;
    for (const c of chosen) {
      const full = (occ[c.id]?.confirmed ?? 0) >= c.capacity;
      if (full && !c.waitlistEnabled) continue;
      await createClassBooking(c.id, memberId, full ? "waitlisted" : "confirmed").then(() => { n++; }, () => {});
    }
    if (n) parts.push(`${n} ${n === 1 ? "clase reservada" : "clases reservadas"}`);
  }
  return parts.length ? parts.join(" y ") : null;
}

export { WEEKDAYS };
