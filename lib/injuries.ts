import { supabase } from "@/lib/supabase";

/** Club injuries (migration 0052): loaded by the medical staff, read by the player's coaches and the player. */

export type InjuryPhase = "reposo" | "kinesiologia" | "diferenciado" | "campo_sin_contacto" | "campo_con_contacto" | "alta";
export type Availability = "no_disponible" | "limitado" | "disponible";

export const PHASES: { key: InjuryPhase; label: string }[] = [
  { key: "reposo", label: "Reposo" },
  { key: "kinesiologia", label: "Kinesiología" },
  { key: "diferenciado", label: "Trabajo diferenciado" },
  { key: "campo_sin_contacto", label: "Campo sin contacto" },
  { key: "campo_con_contacto", label: "Campo con contacto" },
  { key: "alta", label: "Alta" },
];
export const PHASE_LABEL = Object.fromEntries(PHASES.map((p) => [p.key, p.label])) as Record<InjuryPhase, string>;

export const AVAILABILITY: Record<Availability, { label: string; color: string; bg: string; dot: string }> = {
  no_disponible: { label: "No disponible", color: "#B91C1C", bg: "#FEF2F2", dot: "#EF4444" },
  limitado: { label: "Limitado", color: "#B45309", bg: "#FFFBEB", dot: "#F59E0B" },
  disponible: { label: "Disponible", color: "#15803D", bg: "#F0FDF4", dot: "#22C55E" },
};

export const BODY_ZONES = [
  "Cabeza", "Cuello", "Hombro", "Brazo", "Codo", "Muñeca / mano", "Columna dorsal", "Columna lumbar", "Pecho / costillas",
  "Abdomen", "Cadera", "Ingle / aductores", "Isquiotibial", "Cuádriceps", "Rodilla", "Gemelo / sóleo", "Tobillo", "Pie", "Otra",
];
export const INJURY_TYPES = ["Muscular", "Ligamentaria", "Tendinosa", "Ósea / fractura", "Articular", "Contusión", "Otra"];

export type Injury = {
  id: string;
  institutionId: string;
  athleteId: string;
  athleteName: string;
  injuryDate: string;
  bodyZone: string;
  side: "izquierda" | "derecha" | "ambas" | null;
  injuryType: string | null;
  context: "partido" | "entrenamiento" | "otro" | null;
  severity: "leve" | "moderada" | "grave" | null;
  diagnosis: string | null;
  estimatedReturn: string | null;
  phase: InjuryPhase;
  availability: Availability;
  allowedWork: string | null;
  returnedAt: string | null;
  /** Needs / had surgery (null = not specified). */
  surgical: boolean | null;
};

export type InjuryUpdate = {
  id: string;
  authorName: string | null;
  note: string;
  phase: InjuryPhase | null;
  allowedWork: string | null;
  estimatedReturn: string | null;
  createdAt: string;
};

type Row = {
  id: string; institution_id: string; athlete_id: string; injury_date: string; body_zone: string; side: Injury["side"];
  injury_type: string | null; context: Injury["context"]; severity: Injury["severity"]; diagnosis: string | null;
  estimated_return: string | null; phase: InjuryPhase; availability: Availability; allowed_work: string | null;
  returned_at: string | null; athletes?: { full_name: string } | null; surgical?: boolean | null;
};
// "*" keeps optional columns (surgical, migration 0062) from breaking the query while a migration is pending.
const SELECT = "*, athletes(full_name)";

const toInjury = (r: Row): Injury => ({
  id: r.id,
  institutionId: r.institution_id,
  athleteId: r.athlete_id,
  athleteName: r.athletes?.full_name ?? "Jugador",
  injuryDate: r.injury_date,
  bodyZone: r.body_zone,
  side: r.side,
  injuryType: r.injury_type,
  context: r.context,
  severity: r.severity,
  diagnosis: r.diagnosis,
  estimatedReturn: r.estimated_return,
  phase: r.phase,
  availability: r.availability,
  allowedWork: r.allowed_work,
  returnedAt: r.returned_at,
  surgical: r.surgical ?? null,
});

/** All injuries of an institution (medical panel), most recent first. */
export async function fetchInstitutionInjuries(institutionId: string): Promise<Injury[]> {
  const { data, error } = await supabase
    .from("athlete_injuries")
    .select(SELECT)
    .eq("institution_id", institutionId)
    .order("injury_date", { ascending: false });
  if (error || !data) return [];
  return (data as unknown as Row[]).map(toInjury);
}

/** A player's injury history (coach profile view, the player's own profile). */
export async function fetchAthleteInjuries(athleteIds: string[]): Promise<Injury[]> {
  if (!athleteIds.length) return [];
  const { data, error } = await supabase
    .from("athlete_injuries")
    .select(SELECT)
    .in("athlete_id", athleteIds)
    .order("injury_date", { ascending: false });
  if (error || !data) return [];
  return (data as unknown as Row[]).map(toInjury);
}

/** Current (not discharged) injury per athlete, for availability badges. */
export async function fetchActiveInjuriesByAthlete(athleteIds: string[]): Promise<Map<string, Injury>> {
  if (!athleteIds.length) return new Map();
  const { data, error } = await supabase
    .from("athlete_injuries")
    .select(SELECT)
    .in("athlete_id", athleteIds)
    .neq("phase", "alta")
    .order("injury_date", { ascending: false });
  if (error || !data) return new Map();
  const map = new Map<string, Injury>();
  for (const r of data as unknown as Row[]) if (!map.has(r.athlete_id)) map.set(r.athlete_id, toInjury(r));
  return map;
}

export async function fetchInjuryUpdates(injuryId: string): Promise<InjuryUpdate[]> {
  const { data, error } = await supabase
    .from("athlete_injury_updates")
    .select("id, author_name, note, phase, allowed_work, estimated_return, created_at")
    .eq("injury_id", injuryId)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map((u) => ({
    id: u.id,
    authorName: u.author_name,
    note: u.note,
    phase: u.phase as InjuryPhase | null,
    allowedWork: u.allowed_work,
    estimatedReturn: u.estimated_return,
    createdAt: u.created_at,
  }));
}

export type NewInjury = {
  athleteId: string;
  injuryDate: string;
  bodyZone: string;
  side: Injury["side"];
  injuryType: string | null;
  context: Injury["context"];
  severity: Injury["severity"];
  diagnosis: string | null;
  estimatedReturn: string | null;
  phase: InjuryPhase;
  allowedWork: string | null;
  surgical: boolean | null;
};

export async function createInjury(institutionId: string, input: NewInjury): Promise<string> {
  const availability: Availability =
    input.phase === "alta" ? "disponible" : input.phase === "reposo" || input.phase === "kinesiologia" ? "no_disponible" : "limitado";
  const { data, error } = await supabase
    .from("athlete_injuries")
    .insert({
      institution_id: institutionId,
      athlete_id: input.athleteId,
      injury_date: input.injuryDate,
      body_zone: input.bodyZone,
      side: input.side,
      injury_type: input.injuryType,
      context: input.context,
      severity: input.severity,
      diagnosis: input.diagnosis,
      estimated_return: input.estimatedReturn,
      phase: input.phase,
      availability,
      allowed_work: input.allowedWork,
      ...(input.surgical != null ? { surgical: input.surgical } : {}),
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function updateInjury(id: string, patch: Partial<Pick<NewInjury, "bodyZone" | "side" | "injuryType" | "context" | "severity" | "diagnosis" | "injuryDate">>) {
  const { error } = await supabase
    .from("athlete_injuries")
    .update({
      body_zone: patch.bodyZone,
      side: patch.side,
      injury_type: patch.injuryType,
      context: patch.context,
      severity: patch.severity,
      diagnosis: patch.diagnosis,
      injury_date: patch.injuryDate,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

/** A dated progress note; it also moves the injury's phase / allowed work / expected return (DB trigger). */
export async function addInjuryUpdate(
  injuryId: string,
  input: { note: string; phase: InjuryPhase | null; allowedWork: string | null; estimatedReturn: string | null },
) {
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) throw new Error("Sin sesión");
  const authorName = (user.user_metadata?.["full_name"] as string | undefined) ?? user.email ?? null;
  const { error } = await supabase.from("athlete_injury_updates").insert({
    injury_id: injuryId,
    author_id: user.id,
    author_name: authorName,
    note: input.note,
    phase: input.phase,
    allowed_work: input.allowedWork,
    estimated_return: input.estimatedReturn,
  });
  if (error) throw error;
}

export async function deleteInjury(id: string) {
  const { error } = await supabase.from("athlete_injuries").delete().eq("id", id);
  if (error) throw error;
}

/** "Vuelve en ~12 días", "Vuelta estimada vencida" … */
export function returnHint(i: Pick<Injury, "estimatedReturn" | "phase">): string | null {
  if (i.phase === "alta" || !i.estimatedReturn) return null;
  const [y, m, d] = i.estimatedReturn.split("-").map(Number) as [number, number, number];
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - today.getTime()) / 86400000);
  const date = `${d}/${m}`;
  if (days < 0) return `Vuelta estimada: ${date} (vencida)`;
  if (days === 0) return "Vuelve hoy";
  return `Vuelve aprox. el ${date} (${days} ${days === 1 ? "día" : "días"})`;
}

export const fmtDay = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)}/${Number(m)}/${y?.slice(2)}`;
};
