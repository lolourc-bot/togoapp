import { supabase } from "@/lib/supabase";

export type InstitutionClass = {
  id: string; name: string; classType: string | null; coachId: string | null; coachName: string | null;
  room: string | null; date: string; start: string; durationMinutes: number; capacity: number;
  waitlistEnabled: boolean; description: string | null;
  /** The repeating series it belongs to (migration 0085), if any. */
  seriesId: string | null;
};

type Row = {
  id: string; name: string; class_type: string | null; coach_id: string | null; institution_coaches: { full_name: string } | null;
  room: string | null; class_date: string; start_time: string; duration_minutes: number; capacity: number;
  waitlist_enabled: boolean; description: string | null; series_id?: string | null;
};

// "*" so the list keeps working while a migration that adds columns (series_id) is pending.
const SELECT = "*, institution_coaches(full_name)";

function rowToClass(r: Row): InstitutionClass {
  return {
    id: r.id, name: r.name, classType: r.class_type, coachId: r.coach_id, coachName: r.institution_coaches?.full_name ?? null,
    room: r.room, date: r.class_date, start: r.start_time, durationMinutes: r.duration_minutes, capacity: r.capacity,
    waitlistEnabled: r.waitlist_enabled, description: r.description, seriesId: r.series_id ?? null,
  };
}

export async function fetchInstitutionClasses(institutionId: string): Promise<InstitutionClass[]> {
  // A whole year of repeats can pass the 1000 rows a query returns: read it in pages.
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("institution_classes")
      .select(SELECT)
      .eq("institution_id", institutionId)
      .order("class_date", { ascending: true })
      .order("start_time", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (error || !data) break;
    rows.push(...(data as unknown as Row[]));
    if (data.length < 1000) break;
  }
  return rows.map(rowToClass);
}

export type ClassInput = {
  name: string; classType: string | null; coachId: string | null; room: string | null;
  date: string; start: string; durationMinutes: number; capacity: number; waitlistEnabled: boolean; description: string | null;
};

export async function createInstitutionClasses(institutionId: string, inputs: ClassInput[]): Promise<InstitutionClass[]> {
  const { data, error } = await supabase
    .from("institution_classes")
    .insert(inputs.map((input) => ({
      institution_id: institutionId, name: input.name, class_type: input.classType, coach_id: input.coachId,
      room: input.room, class_date: input.date, start_time: input.start, duration_minutes: input.durationMinutes,
      capacity: input.capacity, waitlist_enabled: input.waitlistEnabled, description: input.description,
    })))
    .select(SELECT);
  if (error || !data) throw error;
  return (data as unknown as Row[]).map(rowToClass);
}

export async function updateInstitutionClass(id: string, input: ClassInput) {
  const { error } = await supabase.from("institution_classes").update({
    name: input.name, class_type: input.classType, coach_id: input.coachId, room: input.room,
    class_date: input.date, start_time: input.start, duration_minutes: input.durationMinutes,
    capacity: input.capacity, waitlist_enabled: input.waitlistEnabled, description: input.description,
  }).eq("id", id);
  if (error) throw error;
}

export async function deleteInstitutionClass(id: string) {
  const { error } = await supabase.from("institution_classes").delete().eq("id", id);
  if (error) throw error;
}

/* ── Repeating classes (series, migration 0085) ── */

const seriesRow = (input: Omit<ClassInput, "date">) => ({
  name: input.name, class_type: input.classType, coach_id: input.coachId, room: input.room, start_time: input.start,
  duration_minutes: input.durationMinutes, capacity: input.capacity, waitlist_enabled: input.waitlistEnabled, description: input.description,
});

/** Creates the classes of the gym's indefinite series that are still missing (runs on every visit). */
export async function extendClassSeries(institutionId: string): Promise<void> {
  await supabase.rpc("extend_class_series", { p_institution: institutionId }).then(() => undefined, () => undefined);
}

/**
 * A class that repeats on some weekdays (1 = Monday … 7 = Sunday) from `startDate`, until a date or indefinitely
 * (`until` null). Returns how many classes were created now.
 */
export async function createClassSeries(
  institutionId: string,
  input: Omit<ClassInput, "date">,
  weekdays: number[],
  startDate: string,
  until: string | null,
): Promise<number> {
  const { data, error } = await supabase
    .from("institution_class_series")
    .insert({ institution_id: institutionId, ...seriesRow(input), weekdays: [...weekdays].sort(), start_date: startDate, until })
    .select("id")
    .single();
  if (error || !data) {
    if (/institution_class_series/.test(error?.message ?? "")) throw new Error("Falta correr la actualización de la base (0085) en Supabase.");
    throw error ?? new Error("No se pudo crear");
  }
  const { data: n, error: e2 } = await supabase.rpc("extend_class_series", { p_institution: institutionId });
  if (e2) throw e2;
  return Number(n ?? 0);
}

/** Changes the series' model, so the classes it creates from now on come out the same. */
export async function updateClassSeries(seriesId: string, input: Omit<ClassInput, "date">): Promise<void> {
  await supabase.from("institution_class_series").update(seriesRow(input)).eq("id", seriesId);
}

/**
 * Deletes "only this class", "this and the following" (the series stops the day before) or "all of the series".
 * Returns the ids deleted (to remove them from Google Calendar).
 */
export async function deleteClasses(c: InstitutionClass, scope: "one" | "following" | "all", legacyFollowing: InstitutionClass[] = []): Promise<string[]> {
  if (scope === "one" || (!c.seriesId && scope !== "following")) {
    await deleteInstitutionClass(c.id);
    return [c.id];
  }
  if (!c.seriesId) {
    const ids = [c.id, ...legacyFollowing.map((x) => x.id)];
    const { error } = await supabase.from("institution_classes").delete().in("id", ids);
    if (error) throw error;
    return ids;
  }
  let q = supabase.from("institution_classes").select("id").eq("series_id", c.seriesId);
  if (scope === "following") q = q.gte("class_date", c.date);
  const { data } = await q;
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  if (scope === "all") {
    if (ids.length) await supabase.from("institution_classes").delete().in("id", ids);
    await supabase.from("institution_class_series").delete().eq("id", c.seriesId);
  } else {
    const prev = new Date(c.date + "T12:00");
    prev.setDate(prev.getDate() - 1);
    const until = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}-${String(prev.getDate()).padStart(2, "0")}`;
    await supabase.from("institution_class_series").update({ until }).eq("id", c.seriesId);
    if (ids.length) await supabase.from("institution_classes").delete().in("id", ids);
  }
  return ids;
}
