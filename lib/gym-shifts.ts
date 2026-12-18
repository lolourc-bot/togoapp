import { supabase } from "@/lib/supabase";

/**
 * Fixed shifts ("turnos") of a gym (migration 0082): members always go at the same time, either on fixed days or a
 * number of times per week, can say they won't come one day and make it up in another shift with room.
 * Weekdays are 1 = Monday … 7 = Sunday.
 */
export type Shift = {
  id: string;
  institutionId: string;
  name: string;
  weekdays: number[];
  start: string; // "HH:MM"
  durationMinutes: number;
  capacity: number;
  coachId: string | null;
  active: boolean;
};

export type ShiftAssignment = {
  id: string;
  shiftId: string;
  memberId: string;
  memberName: string;
  mode: "fixed" | "weekly";
  days: number[];
  timesPerWeek: number;
};

export type ShiftEvent = { shiftId: string; memberId: string; date: string; kind: "absent" | "makeup" | "booked" };

export const WEEKDAYS = [
  { n: 1, short: "L", label: "Lun" },
  { n: 2, short: "M", label: "Mar" },
  { n: 3, short: "X", label: "Mié" },
  { n: 4, short: "J", label: "Jue" },
  { n: 5, short: "V", label: "Vie" },
  { n: 6, short: "S", label: "Sáb" },
  { n: 7, short: "D", label: "Dom" },
];

/** ISO weekday (1 = Monday) of a "yyyy-mm-dd" date. */
export const isoWeekday = (date: string) => {
  const d = new Date(date + "T12:00:00").getDay();
  return d === 0 ? 7 : d;
};

export const daysText = (days: number[]) => {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.join() === "1,2,3,4,5") return "Lun a Vie";
  if (sorted.join() === "1,2,3,4,5,6") return "Lun a Sáb";
  return sorted.map((n) => WEEKDAYS[n - 1]!.label).join(", ");
};

export const endOf = (start: string, minutes: number) => {
  const [h = 0, m = 0] = start.split(":").map(Number);
  const t = h * 60 + m + minutes;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

type ShiftRow = { id: string; institution_id: string; name: string; weekdays: number[]; start_time: string; duration_minutes: number; capacity: number; coach_id: string | null; active: boolean };
const rowToShift = (r: ShiftRow): Shift => ({
  id: r.id,
  institutionId: r.institution_id,
  name: r.name,
  weekdays: r.weekdays ?? [],
  start: r.start_time,
  durationMinutes: r.duration_minutes,
  capacity: r.capacity,
  coachId: r.coach_id,
  active: r.active,
});

export async function fetchShifts(institutionId: string): Promise<Shift[]> {
  const { data } = await supabase.from("institution_shifts").select("*").eq("institution_id", institutionId).order("start_time");
  return ((data ?? []) as ShiftRow[]).map(rowToShift);
}

export type ShiftInput = { name: string; weekdays: number[]; start: string; durationMinutes: number; capacity: number; coachId: string | null };

export async function saveShift(institutionId: string, input: ShiftInput, id?: string): Promise<void> {
  const row = {
    name: input.name.trim(),
    weekdays: [...input.weekdays].sort((a, b) => a - b),
    start_time: input.start,
    duration_minutes: input.durationMinutes,
    capacity: input.capacity,
    coach_id: input.coachId,
  };
  const { error } = id
    ? await supabase.from("institution_shifts").update(row).eq("id", id)
    : await supabase.from("institution_shifts").insert({ ...row, institution_id: institutionId });
  if (error) throw new Error(error.message.includes("institution_shifts") ? "Falta correr la actualización de la base (0082) en Supabase." : "No se pudo guardar el turno");
}

export async function deleteShift(id: string): Promise<void> {
  const { error } = await supabase.from("institution_shifts").delete().eq("id", id);
  if (error) throw new Error("No se pudo borrar el turno");
}

type AssignRow = { id: string; shift_id: string; member_id: string; mode: "fixed" | "weekly"; days: number[]; times_per_week: number; institution_members: { full_name: string } | { full_name: string }[] | null };

export async function fetchAssignments(shiftIds: string[]): Promise<ShiftAssignment[]> {
  if (shiftIds.length === 0) return [];
  const { data } = await supabase
    .from("institution_shift_members")
    .select("id, shift_id, member_id, mode, days, times_per_week, institution_members(full_name)")
    .in("shift_id", shiftIds);
  return ((data ?? []) as AssignRow[]).map((r) => {
    const m = Array.isArray(r.institution_members) ? r.institution_members[0] : r.institution_members;
    return { id: r.id, shiftId: r.shift_id, memberId: r.member_id, memberName: m?.full_name ?? "Socio", mode: r.mode, days: r.days ?? [], timesPerWeek: r.times_per_week ?? 0 };
  }).sort((a, b) => a.memberName.localeCompare(b.memberName, "es"));
}

export async function saveAssignment(shiftId: string, memberId: string, mode: "fixed" | "weekly", days: number[], timesPerWeek: number): Promise<void> {
  const { error } = await supabase.from("institution_shift_members").upsert(
    { shift_id: shiftId, member_id: memberId, mode, days: mode === "fixed" ? days : [], times_per_week: mode === "weekly" ? timesPerWeek : 0 },
    { onConflict: "shift_id,member_id" },
  );
  if (error) throw new Error("No se pudo guardar");
}

export async function removeAssignment(id: string): Promise<void> {
  const { error } = await supabase.from("institution_shift_members").delete().eq("id", id);
  if (error) throw new Error("No se pudo quitar");
}

export async function fetchEvents(shiftIds: string[], from: string, to: string): Promise<ShiftEvent[]> {
  if (shiftIds.length === 0) return [];
  const { data } = await supabase
    .from("institution_shift_events")
    .select("shift_id, member_id, date, kind")
    .in("shift_id", shiftIds)
    .gte("date", from)
    .lte("date", to);
  return ((data ?? []) as { shift_id: string; member_id: string; date: string; kind: ShiftEvent["kind"] }[]).map((e) => ({ shiftId: e.shift_id, memberId: e.member_id, date: e.date, kind: e.kind }));
}

/** taken / capacity for each shift and date ("shiftId|date"). */
export async function fetchOccupancy(institutionId: string, from: string, to: string): Promise<Record<string, { taken: number; capacity: number }>> {
  const { data } = await supabase.rpc("shift_occupancy", { p_institution: institutionId, p_from: from, p_to: to });
  const out: Record<string, { taken: number; capacity: number }> = {};
  for (const r of (data ?? []) as { shift_id: string; date: string; taken: number; capacity: number }[]) out[`${r.shift_id}|${r.date}`] = { taken: r.taken, capacity: r.capacity };
  return out;
}

/** Who goes to a shift on a date: fixed members of that day (minus those who said no), make-ups and weekly picks. */
export function expectedFor(shift: Shift, date: string, assignments: ShiftAssignment[], events: ShiftEvent[], names: Record<string, string>) {
  const wd = isoWeekday(date);
  const dayEvents = events.filter((e) => e.shiftId === shift.id && e.date === date);
  const absent = new Set(dayEvents.filter((e) => e.kind === "absent").map((e) => e.memberId));
  const going: { memberId: string; name: string; tag: "" | "Recupera" | "Eligió este día" }[] = [];
  const notGoing: { memberId: string; name: string }[] = [];
  for (const a of assignments.filter((x) => x.shiftId === shift.id && x.mode === "fixed" && x.days.includes(wd))) {
    if (absent.has(a.memberId)) notGoing.push({ memberId: a.memberId, name: a.memberName });
    else going.push({ memberId: a.memberId, name: a.memberName, tag: "" });
  }
  for (const e of dayEvents.filter((x) => x.kind !== "absent")) {
    going.push({ memberId: e.memberId, name: names[e.memberId] ?? "Socio", tag: e.kind === "makeup" ? "Recupera" : "Eligió este día" });
  }
  going.sort((a, b) => a.name.localeCompare(b.name, "es"));
  return { going, notGoing };
}

export async function fetchAttendance(shiftIds: string[], date: string): Promise<Record<string, boolean>> {
  if (shiftIds.length === 0) return {};
  const { data } = await supabase.from("institution_shift_attendance").select("shift_id, member_id, present").in("shift_id", shiftIds).eq("date", date);
  const out: Record<string, boolean> = {};
  for (const r of (data ?? []) as { shift_id: string; member_id: string; present: boolean }[]) out[`${r.shift_id}|${r.member_id}`] = r.present;
  return out;
}

export async function setAttendance(shiftId: string, memberId: string, date: string, present: boolean): Promise<void> {
  const { error } = await supabase.from("institution_shift_attendance").upsert({ shift_id: shiftId, member_id: memberId, date, present }, { onConflict: "shift_id,member_id,date" });
  if (error) throw new Error("No se pudo guardar la asistencia");
}

/* ── The member's side ── */

export async function fetchMyAssignments(memberId: string): Promise<ShiftAssignment[]> {
  const { data } = await supabase.from("institution_shift_members").select("id, shift_id, member_id, mode, days, times_per_week, institution_members(full_name)").eq("member_id", memberId);
  return ((data ?? []) as AssignRow[]).map((r) => ({ id: r.id, shiftId: r.shift_id, memberId: r.member_id, memberName: "", mode: r.mode, days: r.days ?? [], timesPerWeek: r.times_per_week ?? 0 }));
}

export async function fetchMyEvents(memberId: string, from: string, to: string): Promise<ShiftEvent[]> {
  const { data } = await supabase.from("institution_shift_events").select("shift_id, member_id, date, kind").eq("member_id", memberId).gte("date", from).lte("date", to);
  return ((data ?? []) as { shift_id: string; member_id: string; date: string; kind: ShiftEvent["kind"] }[]).map((e) => ({ shiftId: e.shift_id, memberId: e.member_id, date: e.date, kind: e.kind }));
}

const rpcError = (e: { message?: string } | null, fallback: string) => new Error(e?.message?.replace(/^.*?ERROR:\s*/, "") || fallback);

export async function setAbsent(shiftId: string, date: string, absent: boolean): Promise<void> {
  const { error } = await supabase.rpc("shift_set_absent", { p_shift: shiftId, p_date: date, p_absent: absent });
  if (error) throw rpcError(error, "No se pudo avisar");
}

export async function bookShift(shiftId: string, date: string): Promise<"booked" | "makeup"> {
  const { data, error } = await supabase.rpc("shift_book", { p_shift: shiftId, p_date: date });
  if (error) throw rpcError(error, "No se pudo reservar");
  return data === "makeup" ? "makeup" : "booked";
}

export async function unbookShift(shiftId: string, date: string): Promise<void> {
  const { error } = await supabase.rpc("shift_unbook", { p_shift: shiftId, p_date: date });
  if (error) throw rpcError(error, "No se pudo cancelar");
}

export async function myMakeupCredits(institutionId: string): Promise<number> {
  const { data } = await supabase.rpc("my_makeup_credits", { p_institution: institutionId });
  return Number(data ?? 0);
}
