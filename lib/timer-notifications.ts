import { isNativeApp } from "@/lib/native";

/**
 * The phone freezes the app's JavaScript once it's in the background, so the athlete timer can't beep from there.
 * Instead, when the app leaves the screen with a timer running, every upcoming cue (phase changes, new minute, end)
 * is scheduled as a local notification at its exact time; coming back cancels them and the live timer takes over.
 */
export type TimerCue = { at: number; title: string; body?: string };

// A fixed id block so a new schedule always replaces the previous one. iOS keeps at most 64 pending notifications.
const FIRST_ID = 7000;
const MAX = 60;

export async function prepareTimerNotifications(): Promise<void> {
  if (!isNativeApp()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display === "prompt" || perm.display === "prompt-with-rationale") await LocalNotifications.requestPermissions();
}

export async function cancelTimerNotifications(): Promise<void> {
  if (!isNativeApp()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  await LocalNotifications.cancel({ notifications: Array.from({ length: MAX }, (_, i) => ({ id: FIRST_ID + i })) }).catch(() => {});
}

export async function scheduleTimerNotifications(cues: TimerCue[]): Promise<void> {
  if (!isNativeApp()) return;
  await cancelTimerNotifications();
  const upcoming = cues.filter((c) => c.at > Date.now() + 500).sort((a, b) => a.at - b.at).slice(0, MAX);
  if (!upcoming.length) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  await LocalNotifications.schedule({
    notifications: upcoming.map((c, i) => ({
      id: FIRST_ID + i,
      title: c.title,
      body: c.body ?? "",
      schedule: { at: new Date(c.at), allowWhileIdle: true },
      extra: { url: "/timer" },
    })),
  }).catch(() => {});
}

type TimerShape = {
  kind: "Cronómetro" | "Cuenta regresiva" | "AMRAP" | "TABATA" | "EMOM";
  /** Elapsed ms at `now`. */
  elapsed: number;
  total: number;
  work: number;
  rest: number;
  rounds: number;
  emomMinutes: number;
};

/** Every cue still ahead for a running timer, as wall-clock times from `now`. */
export function upcomingTimerCues(t: TimerShape, now: number): TimerCue[] {
  const at = (ms: number) => now + (ms - t.elapsed);
  const cues: TimerCue[] = [];
  const ahead = (ms: number) => ms > t.elapsed && ms < t.total;
  if (t.kind === "TABATA") {
    const cycle = t.work + t.rest || 1;
    for (let r = 0; r < t.rounds; r++) {
      const workEnd = r * cycle + t.work;
      const cycleEnd = (r + 1) * cycle;
      if (t.rest > 0 && ahead(workEnd)) cues.push({ at: at(workEnd), title: "Descanso", body: `Ronda ${r + 1} de ${t.rounds}` });
      if (r + 1 < t.rounds && ahead(cycleEnd)) cues.push({ at: at(cycleEnd), title: "¡Trabajo!", body: `Ronda ${r + 2} de ${t.rounds}` });
    }
  } else if (t.kind === "EMOM") {
    for (let m = 1; m < t.emomMinutes; m++) {
      if (ahead(m * 60000)) cues.push({ at: at(m * 60000), title: `Minuto ${m + 1}`, body: `de ${t.emomMinutes}` });
    }
  }
  if (t.kind !== "Cronómetro" && Number.isFinite(t.total) && t.total > t.elapsed) {
    const title = t.kind === "Cuenta regresiva" ? "¡Tiempo! ⏱" : `¡${t.kind} terminado! 💪`;
    cues.push({ at: at(t.total), title, body: "Volvé a TOGO para registrar cómo te fue." });
  }
  return cues;
}
