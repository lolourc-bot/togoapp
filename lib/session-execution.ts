import { interleaveCircuits } from "@/lib/circuit-order";
import { supabase } from "@/lib/supabase";
import { sessionTitle } from "./session-title";
import type { CircuitType } from "@/components/togo/CircuitModal";
import type { FieldData } from "@/components/togo/AthleteSessionCard";
import { fetchLibraryExercises } from "@/lib/exercise-data";
import { circuitItemId } from "@/lib/session-media";

export type ExecSetRow = { reps: string; weight: string; done: boolean; note: string; noteOpen: boolean; manual?: boolean };
export type ExecExercise = { id: string; label: string; name: string; suggestion: string; videoUrl?: string; sets: ExecSetRow[] };
export type ExecCircuit = { key?: string; type: CircuitType; name: string; rounds: number; minutes: number; items: { name: string; reps: string }[] };
export type ExecBlock = { letter: string; exercises: ExecExercise[]; circuit?: ExecCircuit };

export type SessionForExecution = {
  id: string;
  coachId: string;
  athleteId: string;
  name: string;
  status: string;
  blocks: ExecBlock[];
  /** Field session (run, ride, swim…): the plan and, once done, what the athlete logged. */
  field: FieldData | null;
};

function plannedSets(sets: string, reps: string, weight: string): { reps: string; weight: string }[] {
  const n = Math.max(1, parseInt(sets, 10) || 1);
  return Array.from({ length: n }, () => ({ reps, weight }));
}

export async function fetchSessionForExecution(sessionId: string): Promise<SessionForExecution | null> {
  const { data, error } = await supabase
    .from("athlete_sessions")
    .select("id, coach_id, athlete_id, name, status, items, circuits, field")
    .eq("id", sessionId)
    .single();
  if (error || !data) return null;

  const { data: savedSets } = await supabase
    .from("athlete_session_sets")
    .select("item_id, set_index, reps, weight, done, note")
    .eq("session_id", sessionId);
  const saved = new Map<string, { reps: string; weight: string; done: boolean; note: string }>();
  for (const r of savedSets ?? []) saved.set(`${r.item_id}:${r.set_index}`, r);

  const items = (data.items ?? []) as { id: string; name: string; sets: string; reps: string; weight: string; chain: boolean }[];
  const circuits = (data.circuits ?? []) as {
    type: CircuitType;
    name: string;
    exercises: { name: string; reps: string }[];
    amrapSeconds: number;
    emomRounds: number;
    tabataRounds: number;
    rounds?: number;
    at?: number;
  }[];

  const blocks: ExecBlock[] = [];
  let letterCode = 65;
  // Exercise videos come from the library (TOGO's and the coach's own), matched by exercise name.
  const videos = new Map<string, string>();
  try {
    const library = await fetchLibraryExercises(data.coach_id);
    for (const ex of library) if (ex.videoUrl) videos.set(ex.name.trim().toLowerCase(), ex.videoUrl);
  } catch {
    // No library access: the session still opens, just without videos.
  }

  const runs: (typeof items)[] = [];
  for (let i = 0; i < items.length;) {
    let j = i + 1;
    while (j < items.length && items[j]?.chain) j++;
    runs.push(items.slice(i, j));
    i = j;
  }
  // Circuits sit where the coach put them among the blocks (lib/circuit-order.ts).
  for (const step of interleaveCircuits(runs, circuits)) {
    if (step.kind === "circuit") {
      const c = step.circuit;
      const letter = String.fromCharCode(letterCode++);
      blocks.push({
        letter,
        exercises: [],
        circuit: {
          key: circuitItemId(step.ci),
          type: c.type,
          name: c.name,
          rounds: c.type === "TABATA" ? c.tabataRounds : c.type === "EMOM" ? c.emomRounds : Math.max(1, c.rounds ?? 1),
          minutes: c.type === "AMRAP" ? Math.round((c.amrapSeconds ?? 0) / 60) : 0,
          items: c.exercises.map((e) => ({ name: e.name, reps: e.reps })),
        },
      });
      continue;
    }
    const run = step.group;
    const letter = String.fromCharCode(letterCode++);
    const exercises: ExecExercise[] = run.map((item, k) => ({
      id: item.id,
      label: `${letter}${k + 1}`,
      name: item.name,
      suggestion: "",
      ...(videos.get(item.name.trim().toLowerCase()) ? { videoUrl: videos.get(item.name.trim().toLowerCase())! } : {}),
      sets: plannedSets(item.sets, item.reps, item.weight).map((base, si) => {
        const s = saved.get(`${item.id}:${si}`);
        return { reps: s?.reps ?? base.reps, weight: s?.weight ?? base.weight, done: s?.done ?? false, note: s?.note ?? "", noteOpen: false };
      }),
    }));
    blocks.push({ letter, exercises });
  }

  return { id: data.id, coachId: data.coach_id, athleteId: data.athlete_id, name: sessionTitle(data), status: data.status, blocks, field: (data.field as FieldData | null) ?? null };
}

type SetsPayload = { reps: string; weight: string; done: boolean; note: string }[];

async function writeExerciseSets(coachId: string, sessionId: string, itemId: string, sets: SetsPayload) {
  // The athlete saves their own sets through save_my_session_sets (migration 0070): one atomic replace, only on
  // their own sessions. Writing the table directly is only allowed for the coach.
  const payload = sets.map((s) => ({ reps: s.reps, weight: s.weight, done: s.done, note: s.note }));
  const { error: rpcErr } = await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)(
    "save_my_session_sets", { p_session_id: sessionId, p_item_id: itemId, p_sets: payload },
  );
  if (!rpcErr) return;
  if (!/No es tu sesi/.test(rpcErr.message) && !/function .* does not exist|Could not find the function/i.test(rpcErr.message)) throw rpcErr;
  // Coach (or migration not applied yet): direct write.
  await supabase.from("athlete_session_sets").delete().eq("session_id", sessionId).eq("item_id", itemId);
  if (!sets.length) return;
  const { error } = await supabase.from("athlete_session_sets").insert(
    sets.map((s, i) => ({ coach_id: coachId, session_id: sessionId, item_id: itemId, set_index: i, reps: s.reps, weight: s.weight, done: s.done, note: s.note })),
  );
  if (error) throw error;
}

// Typing "62.5" fires a save per keystroke: wait until the athlete pauses, and keep only the latest sets per exercise.
type Waiter = { resolve: () => void; reject: (e: unknown) => void };
const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => Promise<void> }>();

export function syncExerciseSets(coachId: string, sessionId: string, itemId: string, sets: SetsPayload): Promise<void> {
  const key = `${sessionId}:${itemId}`;
  const prev = pending.get(key);
  if (prev) clearTimeout(prev.timer);
  return new Promise<void>((resolve, reject) => {
    const waiter: Waiter = { resolve, reject };
    // Earlier pending calls for this exercise are superseded by this one (their sets are older).
    const run = async () => {
      pending.delete(key);
      try {
        await writeExerciseSets(coachId, sessionId, itemId, sets);
        waiter.resolve();
      } catch (e) {
        waiter.reject(e);
      }
    };
    pending.set(key, { timer: setTimeout(run, 600), run });
  });
}

/** Saves any sets still waiting for the pause (call before closing the session). */
export async function flushExerciseSets(): Promise<void> {
  const entries = [...pending.values()];
  entries.forEach((e) => clearTimeout(e.timer));
  await Promise.all(entries.map((e) => e.run()));
}

export async function completeSessionExecution(coachId: string, sessionId: string) {
  await flushExerciseSets(); // the last kg typed right before tapping "Terminar"
  // complete_my_session (migration 0055) marks the session done and records the completion in one safe step: the
  // athlete can only close their own sessions. Before it, the "done" update was silently rejected.
  const { error } = await supabase.rpc("complete_my_session", { p_session_id: sessionId });
  if (!error) return;
  // Fallback while the migration isn't applied.
  await supabase.from("athlete_sessions").update({ status: "done" }).eq("id", sessionId);
  const { error: insErr } = await supabase.from("session_completions").insert({ coach_id: coachId, session_id: sessionId });
  if (insErr) throw insErr;
  // The coach's "Atleta completó sesión" is created by the database (migration 0051).
}

/** How the athlete felt (1–5) and how hard it was (RPE 1–10), on their own session. */
export async function setSessionFeeling(sessionId: string, feeling: number) {
  const { error } = await supabase.rpc("rate_my_session", { p_session_id: sessionId, p_feeling: feeling });
  if (error) throw error;
}

export async function setSessionRpe(sessionId: string, rpe: number) {
  const { error } = await supabase.rpc("rate_my_session", { p_session_id: sessionId, p_rpe: rpe });
  if (error) throw error;
}

export type CompletionSummary = { name: string; blocks: number; sets: number; field?: { distance: string; time: string } };

export async function fetchCompletionSummary(sessionId: string): Promise<CompletionSummary | null> {
  const { data, error } = await supabase.from("athlete_sessions").select("name, items, circuits, field").eq("id", sessionId).single();
  if (error || !data) return null;
  const f = data.field as FieldData | null;
  if (f) {
    const distance = f.realDistance || f.distance;
    return { name: sessionTitle(data), blocks: 0, sets: 0, field: { distance: distance ? `${distance} ${f.unit}` : "—", time: f.realTime || f.duration || "—" } };
  }
  const items = (data.items ?? []) as { sets: string; chain: boolean }[];
  const circuits = (data.circuits ?? []) as unknown[];
  let blocks = 0;
  let i = 0;
  while (i < items.length) {
    let j = i + 1;
    while (j < items.length && items[j]?.chain) j++;
    blocks++;
    i = j;
  }
  blocks += circuits.length;
  const sets = items.reduce((sum, it) => sum + Math.max(1, parseInt(it.sets, 10) || 1), 0);
  return { name: sessionTitle(data), blocks, sets };
}

/** Closes a field session with what the athlete actually did (migration 0070). */
export async function completeFieldSession(sessionId: string, result: { realDistance: string; realTime: string; hrAvg: string; hrMax: string; notes: string; rpe: number | null }) {
  await flushExerciseSets(); // interval reps typed right before tapping "Terminar"
  const { error } = await (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)(
    "complete_my_field_session",
    { p_session_id: sessionId, p_real_distance: result.realDistance, p_real_time: result.realTime, p_hr_avg: result.hrAvg, p_hr_max: result.hrMax, p_notes: result.notes, p_rpe: result.rpe },
  );
  if (error) throw new Error(error.message);
}
