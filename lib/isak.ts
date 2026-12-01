/**
 * ISAK restricted profile: what the nutritionist measures and what comes out of it. Pure functions (no I/O) so the
 * numbers can be checked against published worked examples.
 *
 * Measuring (ISAK): every site is taken twice; if the two differ by more than the technical tolerance (5% skinfolds,
 * 1% everything else) a third take is needed. Final value = mean of two, median of three.
 *
 * Equations (all published):
 *   - Somatotype: Heath & Carter (1967), as in Carter (2002) "The Heath-Carter anthropometric somatotype".
 *   - % fat: Yuhasz (1974) with Carter's six sites; Durnin & Womersley (1974) density + Siri (1961); Faulkner (1968),
 *     men only. Coefficients checked against published sources (Nov 2026).
 */

export type Sex = "m" | "f";

export type SiteKey =
  | "weight" | "height"
  | "triceps" | "subscapular" | "biceps" | "iliacCrest" | "supraspinale" | "abdominal" | "thigh" | "calfSkinfold"
  | "armRelaxed" | "armFlexed" | "waist" | "hip" | "calfGirth"
  | "humerus" | "femur";

export type SiteGroup = "basicas" | "pliegues" | "perimetros" | "diametros";

export const SITES: { key: SiteKey; label: string; unit: "kg" | "cm" | "mm"; group: SiteGroup; min: number; max: number }[] = [
  { key: "weight", label: "Peso", unit: "kg", group: "basicas", min: 20, max: 250 },
  { key: "height", label: "Talla", unit: "cm", group: "basicas", min: 100, max: 230 },
  { key: "triceps", label: "Tríceps", unit: "mm", group: "pliegues", min: 2, max: 60 },
  { key: "subscapular", label: "Subescapular", unit: "mm", group: "pliegues", min: 3, max: 70 },
  { key: "biceps", label: "Bíceps", unit: "mm", group: "pliegues", min: 1.5, max: 50 },
  { key: "iliacCrest", label: "Cresta ilíaca", unit: "mm", group: "pliegues", min: 2, max: 70 },
  { key: "supraspinale", label: "Supraespinal", unit: "mm", group: "pliegues", min: 2, max: 60 },
  { key: "abdominal", label: "Abdominal", unit: "mm", group: "pliegues", min: 2, max: 80 },
  { key: "thigh", label: "Muslo frontal", unit: "mm", group: "pliegues", min: 2, max: 80 },
  { key: "calfSkinfold", label: "Pantorrilla medial", unit: "mm", group: "pliegues", min: 2, max: 60 },
  { key: "armRelaxed", label: "Brazo relajado", unit: "cm", group: "perimetros", min: 15, max: 60 },
  { key: "armFlexed", label: "Brazo flexionado en tensión", unit: "cm", group: "perimetros", min: 15, max: 65 },
  { key: "waist", label: "Cintura (mínima)", unit: "cm", group: "perimetros", min: 45, max: 170 },
  { key: "hip", label: "Cadera (glúteo máximo)", unit: "cm", group: "perimetros", min: 60, max: 180 },
  { key: "calfGirth", label: "Pantorrilla máxima", unit: "cm", group: "perimetros", min: 20, max: 60 },
  { key: "humerus", label: "Húmero (biepicondilar)", unit: "cm", group: "diametros", min: 4, max: 10 },
  { key: "femur", label: "Fémur (bicondilar)", unit: "cm", group: "diametros", min: 6, max: 14 },
];
export const SITE = Object.fromEntries(SITES.map((s) => [s.key, s])) as Record<SiteKey, (typeof SITES)[number]>;
export const GROUP_LABEL: Record<SiteGroup, string> = { basicas: "Básicas", pliegues: "Pliegues cutáneos", perimetros: "Perímetros", diametros: "Diámetros óseos" };

export const SKINFOLDS: SiteKey[] = ["triceps", "subscapular", "biceps", "iliacCrest", "supraspinale", "abdominal", "thigh", "calfSkinfold"];
const SUM6: SiteKey[] = ["triceps", "subscapular", "supraspinale", "abdominal", "thigh", "calfSkinfold"];

/** Takes per site, as typed (null = empty). */
export type Takes = Partial<Record<SiteKey, (number | null)[]>>;

export const tolerancePct = (key: SiteKey) => (SITE[key].group === "pliegues" ? 5 : 1);

/** Whether the first two takes differ by more than ISAK's tolerance (so a third one is needed). */
export function needsThird(key: SiteKey, takes: (number | null)[] | undefined): boolean {
  const [a, b] = takes ?? [];
  if (a == null || b == null) return false;
  const ref = Math.min(a, b);
  return ref > 0 && (Math.abs(a - b) / ref) * 100 > tolerancePct(key);
}

/** Final value of a site: one take as is, mean of two, median of three. Null when the site is incomplete. */
export function siteValue(key: SiteKey, takes: (number | null)[] | undefined): number | null {
  const t = (takes ?? []).filter((v): v is number => v != null && Number.isFinite(v));
  if (t.length === 0) return null;
  if (t.length === 1) return t[0]!;
  if (needsThird(key, takes) && t.length < 3) return null;
  if (t.length >= 3) return [...t.slice(0, 3)].sort((x, y) => x - y)[1]!;
  return (t[0]! + t[1]!) / 2;
}

export const outOfRange = (key: SiteKey, v: number | null) => v != null && (v < SITE[key].min || v > SITE[key].max);

export type FatEquation = "yuhasz" | "durnin" | "faulkner";
export const FAT_EQUATIONS: { key: FatEquation; label: string; hint: string }[] = [
  { key: "yuhasz", label: "Yuhasz (6 pliegues)", hint: "Muy usada en deportistas. Tríceps, subescapular, supraespinal, abdominal, muslo y pantorrilla." },
  { key: "durnin", label: "Durnin-Womersley", hint: "Según edad y sexo, con densidad + Siri. Bíceps, tríceps, subescapular y cresta ilíaca." },
  { key: "faulkner", label: "Faulkner (4 pliegues, solo hombres)", hint: "Solo para hombres. Tríceps, subescapular, supraespinal y abdominal." },
];

/** Sites each % fat equation needs (plus weight and height, for fat/lean mass and BMI). */
export const EQUATION_SITES: Record<FatEquation, SiteKey[]> = {
  yuhasz: ["weight", "height", "triceps", "subscapular", "supraspinale", "abdominal", "thigh", "calfSkinfold"],
  durnin: ["weight", "height", "biceps", "triceps", "subscapular", "iliacCrest"],
  faulkner: ["weight", "height", "triceps", "subscapular", "supraspinale", "abdominal"],
};
// Durnin & Womersley (1974): D = c − m·log10(Σ4), by sex and age band (incl. under 17).
const DW: Record<Sex, { upTo: number; c: number; m: number }[]> = {
  m: [
    { upTo: 16, c: 1.1533, m: 0.0643 },
    { upTo: 19, c: 1.162, m: 0.063 },
    { upTo: 29, c: 1.1631, m: 0.0632 },
    { upTo: 39, c: 1.1422, m: 0.0544 },
    { upTo: 49, c: 1.162, m: 0.07 },
    { upTo: 200, c: 1.1715, m: 0.0779 },
  ],
  f: [
    { upTo: 16, c: 1.1369, m: 0.0598 },
    { upTo: 19, c: 1.1549, m: 0.0678 },
    { upTo: 29, c: 1.1599, m: 0.0717 },
    { upTo: 39, c: 1.1423, m: 0.0632 },
    { upTo: 49, c: 1.1333, m: 0.0612 },
    { upTo: 200, c: 1.1339, m: 0.0645 },
  ],
};

const sum = (v: Partial<Record<SiteKey, number | null>>, keys: SiteKey[]) =>
  keys.every((k) => v[k] != null) ? keys.reduce((s, k) => s + (v[k] as number), 0) : null;

export function bodyFatPct(eq: FatEquation, v: Partial<Record<SiteKey, number | null>>, sex: Sex | null, age: number | null): number | null {
  if (!sex) return null;
  if (eq === "faulkner") {
    // Validated in men only (Faulkner 1968; GREC consensus, Arch Med Deporte).
    if (sex !== "m") return null;
    const s = sum(v, ["triceps", "subscapular", "supraspinale", "abdominal"]);
    return s == null ? null : 0.153 * s + 5.783;
  }
  if (eq === "yuhasz") {
    const s = sum(v, SUM6);
    if (s == null) return null;
    return sex === "m" ? 0.1051 * s + 2.585 : 0.1548 * s + 3.58;
  }
  const s = sum(v, ["biceps", "triceps", "subscapular", "iliacCrest"]);
  if (s == null || age == null) return null;
  const row = DW[sex].find((r) => age <= r.upTo)!;
  const density = row.c - row.m * Math.log10(s);
  return 495 / density - 450;
}

export type Somatotype = { endo: number; meso: number; ecto: number; x: number; y: number };

/** Heath-Carter anthropometric somatotype. */
export function somatotype(v: Partial<Record<SiteKey, number | null>>): Somatotype | null {
  const { height: h, weight: w, triceps, subscapular, supraspinale, calfSkinfold, humerus, femur, armFlexed, calfGirth } = v;
  if (h == null || w == null || triceps == null || subscapular == null || supraspinale == null) return null;
  if (calfSkinfold == null || humerus == null || femur == null || armFlexed == null || calfGirth == null) return null;
  const X = (triceps + subscapular + supraspinale) * (170.18 / h);
  const endo = -0.7182 + 0.1451 * X - 0.00068 * X ** 2 + 0.0000014 * X ** 3;
  const meso = 0.858 * humerus + 0.601 * femur + 0.188 * (armFlexed - triceps / 10) + 0.161 * (calfGirth - calfSkinfold / 10) - 0.131 * h + 4.5;
  const hwr = h / Math.cbrt(w);
  const ecto = hwr >= 40.75 ? 0.732 * hwr - 28.58 : hwr > 38.25 ? 0.463 * hwr - 17.63 : 0.1;
  // Ratings below 0.5 are reported as 0.5 for endomorphy/mesomorphy and 0.1 for ectomorphy (Carter 2002).
  const e = Math.max(endo, 0.5);
  const m = Math.max(meso, 0.5);
  const c = Math.max(ecto, 0.1);
  return { endo: e, meso: m, ecto: c, x: c - e, y: 2 * m - (e + c) };
}

/** Carter's 13 categories, worded in Spanish. Equal = within 0.5. */
export function somatotypeCategory(s: Somatotype): string {
  const parts = [
    { k: "endo", v: s.endo, noun: "endomorfo", adj: "endomórfico" },
    { k: "meso", v: s.meso, noun: "mesomorfo", adj: "mesomórfico" },
    { k: "ecto", v: s.ecto, noun: "ectomorfo", adj: "ectomórfico" },
  ].sort((a, b) => b.v - a.v);
  const [hi, mid, lo] = parts as [(typeof parts)[number], (typeof parts)[number], (typeof parts)[number]];
  if (hi.v - lo.v <= 1) return "Central";
  if (hi.v - mid.v <= 0.5) {
    // Two dominant and equal (Carter: mesomorph-endomorph, mesomorph-ectomorph, endomorph-ectomorph).
    const pair = [hi.k, mid.k].sort().join("+");
    return pair === "endo+meso" ? "Meso-endomorfo" : pair === "ecto+meso" ? "Meso-ectomorfo" : "Endo-ectomorfo";
  }
  if (mid.v - lo.v <= 0.5) return `${cap(hi.noun)} balanceado`;
  return `${cap(hi.noun)} ${mid.adj}`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type IsakResults = {
  sum6: number | null;
  sum8: number | null;
  fatPct: number | null;
  fatEquation: FatEquation;
  fatMassKg: number | null;
  leanMassKg: number | null;
  bmi: number | null;
  waistHip: number | null;
  armCorrected: number | null;
  calfCorrected: number | null;
  somatotype: Somatotype | null;
  values: Partial<Record<SiteKey, number>>;
};

export function computeIsak(takes: Takes, sex: Sex | null, age: number | null, eq: FatEquation): IsakResults {
  const values: Partial<Record<SiteKey, number>> = {};
  for (const s of SITES) {
    const v = siteValue(s.key, takes[s.key]);
    if (v != null) values[s.key] = v;
  }
  const fatPct = bodyFatPct(eq, values, sex, age);
  const w = values.weight ?? null;
  const h = values.height ?? null;
  const fatMassKg = fatPct != null && w != null ? (w * fatPct) / 100 : null;
  return {
    sum6: sum(values, SUM6),
    sum8: sum(values, SKINFOLDS),
    fatPct,
    fatEquation: eq,
    fatMassKg,
    leanMassKg: fatMassKg != null && w != null ? w - fatMassKg : null,
    bmi: w != null && h != null ? w / (h / 100) ** 2 : null,
    waistHip: values.waist != null && values.hip != null ? values.waist / values.hip : null,
    // Girth corrected for the skinfold over it (ISAK): girth − π·skinfold(cm).
    armCorrected: values.armRelaxed != null && values.triceps != null ? values.armRelaxed - (Math.PI * values.triceps) / 10 : null,
    calfCorrected: values.calfGirth != null && values.calfSkinfold != null ? values.calfGirth - (Math.PI * values.calfSkinfold) / 10 : null,
    somatotype: somatotype(values),
    values,
  };
}

/** 12,3 style (Argentine decimal comma); "—" when missing. */
export const fmt1 = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : v.toFixed(d).replace(".", ","));

/** Age in whole years on a given date. */
export function ageOn(birthdate: string | null | undefined, onIso: string): number | null {
  if (!birthdate) return null;
  const [by, bm, bd] = birthdate.slice(0, 10).split("-").map(Number) as [number, number, number];
  const [y, m, d] = onIso.slice(0, 10).split("-").map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
