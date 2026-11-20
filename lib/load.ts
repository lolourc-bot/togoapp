import { supabase } from "@/lib/supabase";

/**
 * Training load (migration 0055): RPE (1–10, how hard it felt) × minutes, for sessions and matches.
 * Acute = last 7 days; chronic = weekly average of the last 28. Their ratio flags sudden jumps, when injury risk
 * goes up: above 1.5 is a spike, 1.3–1.5 high, 0.8–1.3 the usual zone, below 0.8 low.
 */

export type LoadWindow = { athleteId: string; acute: number; chronic: number; unrated: number };
export type WeekLoad = { weekStart: string; sessionLoad: number; matchLoad: number };
export type LoadStatus = "pico" | "alta" | "optima" | "baja" | "sin_datos";

export const LOAD_STATUS: Record<LoadStatus, { label: string; color: string; bg: string; hint: string }> = {
  pico: { label: "Pico de carga", color: "#B91C1C", bg: "#FEF2F2", hint: "Subió mucho respecto de sus semanas anteriores" },
  alta: { label: "Carga alta", color: "#B45309", bg: "#FFFBEB", hint: "Por encima de lo habitual" },
  optima: { label: "Carga habitual", color: "#15803D", bg: "#F0FDF4", hint: "En línea con sus semanas anteriores" },
  baja: { label: "Carga baja", color: "#475569", bg: "#F1F5F9", hint: "Por debajo de lo habitual" },
  sin_datos: { label: "Sin datos", color: "#94A3B8", bg: "#F8FAFC", hint: "Todavía no puntuó sesiones ni partidos" },
};

export function loadStatus(w: Pick<LoadWindow, "acute" | "chronic"> | undefined): { status: LoadStatus; ratio: number | null } {
  if (!w || (w.acute === 0 && w.chronic === 0)) return { status: "sin_datos", ratio: null };
  if (w.chronic === 0) return { status: w.acute > 0 ? "alta" : "sin_datos", ratio: null };
  const ratio = Math.round((w.acute / w.chronic) * 100) / 100;
  return { status: ratio > 1.5 ? "pico" : ratio > 1.3 ? "alta" : ratio >= 0.8 ? "optima" : "baja", ratio };
}

export async function fetchLoadWindows(athleteIds: string[]): Promise<Map<string, LoadWindow>> {
  if (!athleteIds.length) return new Map();
  const { data, error } = await supabase.rpc("athlete_load_window", { p_athlete_ids: athleteIds });
  if (error || !Array.isArray(data)) return new Map();
  return new Map(
    (data as { athlete_id: string; acute: number; chronic: number; unrated: number }[]).map((r) => [
      r.athlete_id,
      { athleteId: r.athlete_id, acute: r.acute, chronic: r.chronic, unrated: r.unrated },
    ]),
  );
}

/** Weekly load of one or more athletes (summed), last `weeks` weeks, oldest first, empty weeks included. */
export async function fetchWeeklyLoad(athleteIds: string[], weeks = 6): Promise<WeekLoad[]> {
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const out: WeekLoad[] = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() - (weeks - 1 - i) * 7);
    return { weekStart: key(d), sessionLoad: 0, matchLoad: 0 };
  });
  if (!athleteIds.length) return out;
  const { data, error } = await supabase.rpc("athlete_weekly_load", { p_athlete_ids: athleteIds, p_weeks: weeks });
  if (error || !Array.isArray(data)) return out;
  const byWeek = new Map(out.map((w) => [w.weekStart, w]));
  for (const r of data as { week_start: string; session_load: number; match_load: number }[]) {
    const w = byWeek.get(r.week_start);
    if (w) {
      w.sessionLoad += r.session_load;
      w.matchLoad += r.match_load;
    }
  }
  return out;
}

export async function rateMatch(matchId: string, rpe: number) {
  const { error } = await supabase.rpc("rate_my_match", { p_match_id: matchId, p_rpe: rpe });
  if (error) throw error;
}

export async function fetchMyUnratedMatches(): Promise<{ matchId: string; date: string; rival: string; minutes: number }[]> {
  const { data, error } = await supabase.rpc("my_unrated_matches", { p_days: 4 });
  if (error || !Array.isArray(data)) return [];
  return (data as { match_id: string; match_date: string; rival: string; minutes: number }[]).map((r) => ({
    matchId: r.match_id,
    date: r.match_date,
    rival: r.rival,
    minutes: r.minutes,
  }));
}

/** Borg CR-10 in plain words, for the 1–10 picker. */
export const RPE_LABEL: Record<number, string> = {
  1: "Muy suave", 2: "Suave", 3: "Moderado", 4: "Algo duro", 5: "Duro", 6: "Duro", 7: "Muy duro", 8: "Muy duro", 9: "Durísimo", 10: "Máximo",
};
