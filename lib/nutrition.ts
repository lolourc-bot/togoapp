import { supabase } from "@/lib/supabase";
import type { FatEquation, IsakResults, Sex, Takes } from "@/lib/isak";

/** Club nutrition (migration 0054): measurements over time and guidelines, loaded by the nutritionists. */

export type Measurement = {
  id: string;
  athleteId: string;
  measuredAt: string;
  weightKg: number | null;
  heightCm: number | null;
  bodyFatPct: number | null;
  muscleMassKg: number | null;
  skinfoldSumMm: number | null;
  waistCm: number | null;
  notes: string | null;
  authorName: string | null;
  /** "isak" = full measurement (raw takes + computed results, migration 0064). */
  protocol: "rapida" | "isak";
  isak: IsakRaw | null;
  results: IsakResults | null;
};

export type IsakRaw = { sex: Sex | null; age: number | null; equation: FatEquation; takes: Takes };

export type NoteKind = "pauta" | "suplementacion" | "objetivo" | "nota";
export const NOTE_KIND_LABEL: Record<NoteKind, string> = { pauta: "Pauta", suplementacion: "Suplementación", objetivo: "Objetivo", nota: "Nota" };

export type NutritionNote = {
  id: string;
  athleteId: string;
  kind: NoteKind;
  title: string;
  body: string | null;
  active: boolean;
  authorName: string | null;
  createdAt: string;
};

/** The fields a measurement can have, with how to show them. */
export const METRICS = [
  { key: "weightKg", col: "weight_kg", label: "Peso", unit: "kg" },
  { key: "bodyFatPct", col: "body_fat_pct", label: "% grasa", unit: "%" },
  { key: "muscleMassKg", col: "muscle_mass_kg", label: "Masa muscular", unit: "kg" },
  { key: "skinfoldSumMm", col: "skinfold_sum_mm", label: "Σ pliegues", unit: "mm" },
  { key: "waistCm", col: "waist_cm", label: "Cintura", unit: "cm" },
  { key: "heightCm", col: "height_cm", label: "Altura", unit: "cm" },
] as const;
export type MetricKey = (typeof METRICS)[number]["key"];

const n = (v: unknown) => (v == null ? null : Number(v));

type MRow = {
  id: string; athlete_id: string; measured_at: string; weight_kg: unknown; height_cm: unknown; body_fat_pct: unknown;
  muscle_mass_kg: unknown; skinfold_sum_mm: unknown; waist_cm: unknown; notes: string | null; author_name: string | null;
  protocol?: string | null; isak?: IsakRaw | null; results?: IsakResults | null;
};
const toMeasurement = (r: MRow): Measurement => ({
  id: r.id,
  athleteId: r.athlete_id,
  measuredAt: r.measured_at,
  weightKg: n(r.weight_kg),
  heightCm: n(r.height_cm),
  bodyFatPct: n(r.body_fat_pct),
  muscleMassKg: n(r.muscle_mass_kg),
  skinfoldSumMm: n(r.skinfold_sum_mm),
  waistCm: n(r.waist_cm),
  notes: r.notes,
  authorName: r.author_name,
  protocol: r.protocol === "isak" ? "isak" : "rapida",
  isak: r.isak ?? null,
  results: r.results ?? null,
});

/** Oldest → newest, for charts. */
export async function fetchMeasurements(athleteIds: string[]): Promise<Measurement[]> {
  if (!athleteIds.length) return [];
  const { data, error } = await supabase
    .from("athlete_measurements")
    .select("*")
    .in("athlete_id", athleteIds)
    .order("measured_at", { ascending: true });
  if (error || !data) return [];
  return (data as MRow[]).map(toMeasurement);
}

/** Latest measurement per athlete of an institution (nutrition list). */
export async function fetchLatestMeasurements(institutionId: string): Promise<Map<string, { last: Measurement; prev: Measurement | null; count: number }>> {
  const { data, error } = await supabase
    .from("athlete_measurements")
    .select("*")
    .eq("institution_id", institutionId)
    .order("measured_at", { ascending: false });
  const map = new Map<string, { last: Measurement; prev: Measurement | null; count: number }>();
  if (error || !data) return map;
  for (const r of data as MRow[]) {
    const m = toMeasurement(r);
    const cur = map.get(m.athleteId);
    if (!cur) map.set(m.athleteId, { last: m, prev: null, count: 1 });
    else map.set(m.athleteId, { ...cur, prev: cur.prev ?? m, count: cur.count + 1 });
  }
  return map;
}

export type MeasurementInput = Omit<Measurement, "id" | "athleteId" | "authorName" | "protocol" | "isak" | "results">;

async function authorName() {
  const { data: { session } } = await supabase.auth.getSession();
  const u = session?.user;
  return (u?.user_metadata?.["full_name"] as string | undefined) ?? u?.email ?? null;
}

export async function addMeasurement(athleteId: string, m: MeasurementInput) {
  const { error } = await supabase.from("athlete_measurements").insert({
    athlete_id: athleteId,
    measured_at: m.measuredAt,
    weight_kg: m.weightKg,
    height_cm: m.heightCm,
    body_fat_pct: m.bodyFatPct,
    muscle_mass_kg: m.muscleMassKg,
    skinfold_sum_mm: m.skinfoldSumMm,
    waist_cm: m.waistCm,
    notes: m.notes,
    author_name: await authorName(),
  });
  if (error) throw error;
}

const inRange = (v: number | null, lo: number, hi: number) => (v != null && v >= lo && v <= hi ? v : null);
const r1 = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);

/** Full ISAK measurement: raw takes + results; the headline numbers also go to the usual columns. */
export async function addIsakMeasurement(athleteId: string, input: { measuredAt: string; notes: string | null; raw: IsakRaw; results: IsakResults }) {
  const v = input.results.values;
  const { error } = await supabase.from("athlete_measurements").insert({
    athlete_id: athleteId,
    measured_at: input.measuredAt,
    protocol: "isak",
    isak: input.raw,
    results: input.results,
    weight_kg: r1(v.weight, 2),
    height_cm: r1(v.height),
    // The column only takes 2–70 %; an equation can land outside it with very low skinfolds (kept in `results`).
    body_fat_pct: inRange(r1(input.results.fatPct), 2, 70),
    skinfold_sum_mm: inRange(r1(input.results.sum6), 5, 400),
    waist_cm: r1(v.waist),
    notes: input.notes,
    author_name: await authorName(),
  });
  if (error) throw error;
}

export async function deleteMeasurement(id: string) {
  const { error } = await supabase.from("athlete_measurements").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchNutritionNotes(athleteIds: string[]): Promise<NutritionNote[]> {
  if (!athleteIds.length) return [];
  const { data, error } = await supabase
    .from("athlete_nutrition_notes")
    .select("*")
    .in("athlete_id", athleteIds)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return (data as { id: string; athlete_id: string; kind: NoteKind; title: string; body: string | null; active: boolean; author_name: string | null; created_at: string }[]).map((r) => ({
    id: r.id,
    athleteId: r.athlete_id,
    kind: r.kind,
    title: r.title,
    body: r.body,
    active: r.active,
    authorName: r.author_name,
    createdAt: r.created_at,
  }));
}

export async function addNutritionNote(athleteId: string, input: { kind: NoteKind; title: string; body: string | null }) {
  const { error } = await supabase.from("athlete_nutrition_notes").insert({ athlete_id: athleteId, ...input, author_name: await authorName() });
  if (error) throw error;
}

export async function setNutritionNoteActive(id: string, active: boolean) {
  const { error } = await supabase.from("athlete_nutrition_notes").update({ active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function deleteNutritionNote(id: string) {
  const { error } = await supabase.from("athlete_nutrition_notes").delete().eq("id", id);
  if (error) throw error;
}

export const fmtNum = (v: number | null, unit: string) => (v == null ? "—" : `${Number.isInteger(v) ? v : v.toFixed(1).replace(".", ",")} ${unit}`);
export const delta = (a: number | null, b: number | null) => (a == null || b == null ? null : Math.round((a - b) * 10) / 10);
