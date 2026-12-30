import { createServerFn } from "@tanstack/react-start";
import Anthropic from "@anthropic-ai/sdk";
import { withSession } from "@/lib/server-auth";

/**
 * Toguito inside a gym/club panel. Besides answering questions it can PROPOSE recurring classes (gym) or practices
 * (club) from a sentence like "creame yoga los viernes a las 11 con 20 cupos". It never writes anything: the
 * proposal goes back to the browser, which shows it as a card and creates the rows only when the person confirms.
 */

export type InstToguitoMessage = { role: "user" | "assistant"; content: string };

export type ClassProposal = {
  kind: "classes";
  name: string;
  classType: string | null;
  /** 0 = lunes … 6 = domingo */
  weekdays: number[];
  start: string; // HH:MM
  durationMinutes: number;
  capacity: number;
  waitlistEnabled: boolean;
  coachId: string | null;
  room: string | null;
  startDate: string; // YYYY-MM-DD
  weeks: number;
  description: string | null;
};

export type PracticeProposal = {
  kind: "practices";
  teamId: string;
  name: string | null;
  weekdays: number[];
  start: string;
  end: string;
  place: string | null;
  startDate: string;
  weeks: number;
  notes: string | null;
};

export type InstToguitoContext = {
  mode: "club" | "gym";
  institutionName: string;
  canCreate: boolean;
  coaches: { id: string; name: string }[];
  teams: { id: string; name: string }[];
};

const MAX_MESSAGES = 20;
const DAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

function todayInBA(): { iso: string; weekday: string } {
  const now = new Date();
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(now);
  const weekday = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long" }).format(now);
  return { iso, weekday };
}

const weekdaysSchema = {
  type: "array",
  items: { type: "integer", minimum: 0, maximum: 6 },
  description: "Días de la semana: 0 = lunes, 1 = martes, 2 = miércoles, 3 = jueves, 4 = viernes, 5 = sábado, 6 = domingo.",
} as const;

const CLASS_TOOL: Anthropic.Tool = {
  name: "propose_classes",
  description:
    "Propone crear una clase que se repite semanalmente en el gimnasio. Usala cuando te pidan crear o programar clases. No crea nada: la persona ve la propuesta y confirma.",
  input_schema: {
    type: "object",
    properties: {
      name: { type: "string", description: "Nombre de la clase, por ejemplo \"Yoga\"." },
      class_type: { type: ["string", "null"], description: "Tipo o disciplina, si se distingue del nombre." },
      weekdays: weekdaysSchema,
      start: { type: "string", description: "Hora de inicio en formato HH:MM de 24 horas." },
      duration_minutes: { type: "integer", description: "Duración en minutos. Si no la dicen, 60." },
      capacity: { type: "integer", description: "Cupo máximo de personas." },
      waitlist_enabled: { type: "boolean", description: "Lista de espera cuando se llena. Si no lo dicen, true." },
      coach_id: { type: ["string", "null"], description: "id del entrenador de la lista, solo si lo nombran." },
      room: { type: ["string", "null"], description: "Sala o lugar, si lo dicen." },
      start_date: { type: "string", description: "Primer día desde el que se repite, YYYY-MM-DD. Si no lo dicen, hoy." },
      weeks: { type: "integer", description: "Cuántas semanas se repite. Si no lo dicen, 8." },
      description: { type: ["string", "null"] },
    },
    required: ["name", "weekdays", "start", "duration_minutes", "capacity", "start_date", "weeks"],
  },
};

const PRACTICE_TOOL: Anthropic.Tool = {
  name: "propose_practices",
  description:
    "Propone crear prácticas que se repiten semanalmente para un equipo del club. Usala cuando te pidan crear o programar prácticas o entrenamientos de un equipo. No crea nada: la persona ve la propuesta y confirma.",
  input_schema: {
    type: "object",
    properties: {
      team_id: { type: "string", description: "id del equipo de la lista." },
      name: { type: ["string", "null"], description: "Nombre opcional de la práctica." },
      weekdays: weekdaysSchema,
      start: { type: "string", description: "Hora de inicio HH:MM (24 h)." },
      end: { type: "string", description: "Hora de fin HH:MM (24 h). Si no la dicen, 1 h 30 después del inicio." },
      place: { type: ["string", "null"], description: "Cancha o lugar, si lo dicen." },
      start_date: { type: "string", description: "Primer día, YYYY-MM-DD. Si no lo dicen, hoy." },
      weeks: { type: "integer", description: "Cuántas semanas se repite. Si no lo dicen, 8." },
      notes: { type: ["string", "null"] },
    },
    required: ["team_id", "weekdays", "start", "end", "start_date", "weeks"],
  },
};

function systemPrompt(ctx: InstToguitoContext): string {
  const today = todayInBA();
  const isGym = ctx.mode === "gym";
  const people = ctx.coaches.length ? ctx.coaches.map((c) => `- ${c.name} (id: ${c.id})`).join("\n") : "- (todavía no hay entrenadores cargados)";
  const teams = ctx.teams.length ? ctx.teams.map((t) => `- ${t.name} (id: ${t.id})`).join("\n") : "- (todavía no hay equipos cargados)";
  return `Sos Toguito, el lobo asistente de TOGO. Estás dentro del panel de ${isGym ? "un gimnasio" : "un club"}: "${ctx.institutionName}". Ayudás con dudas sobre cómo usar el panel (socios, cuotas, caja, entrenadores, ${isGym ? "clases y cupos" : "equipos y prácticas"}, accesos y plan).

Hoy es ${today.weekday} ${today.iso} (hora de Argentina).

${isGym ? `Podés proponer clases con la herramienta propose_classes cuando te pidan crear o programar clases.` : `Podés proponer prácticas de un equipo con la herramienta propose_practices cuando te pidan crear o programar prácticas.`}
${ctx.canCreate ? "" : "IMPORTANTE: esta persona tiene acceso de recepción y NO puede crear ni editar " + (isGym ? "clases" : "prácticas") + ". Si te lo pide, explicale que eso lo hace el dueño o alguien con acceso completo, y no uses la herramienta."}

${isGym ? `Entrenadores del gimnasio:\n${people}` : `Equipos del club:\n${teams}`}

Cómo trabajar:
- Si falta un dato imprescindible (${isGym ? "el cupo o el horario" : "el equipo o el horario"}), preguntalo en una oración en vez de inventarlo. Los demás datos tienen valores por defecto.
- Si nombran a ${isGym ? "un entrenador" : "un equipo"} que no está en la lista, decilo y preguntá cuál es.
- "A las 11" o "11hs" es 11:00; "a las 7 de la tarde" es 19:00.
- No digas que ya creaste algo: vos solo proponés y la persona confirma con un botón.
- Español rioplatense, cálido y breve, sin markdown.`;
}

function validWeekdays(v: unknown): number[] | null {
  if (!Array.isArray(v)) return null;
  const days = [...new Set(v.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  return days.length ? days : null;
}

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  Number.isInteger(v) ? Math.min(max, Math.max(min, v as number)) : fallback;

function toClassProposal(i: Record<string, unknown>, ctx: InstToguitoContext): ClassProposal | null {
  const weekdays = validWeekdays(i["weekdays"]);
  const start = String(i["start"] ?? "");
  const name = String(i["name"] ?? "").trim();
  if (!weekdays || !HHMM.test(start) || !name) return null;
  const coachId = typeof i["coach_id"] === "string" && ctx.coaches.some((c) => c.id === i["coach_id"]) ? (i["coach_id"] as string) : null;
  const startDate = typeof i["start_date"] === "string" && YMD.test(i["start_date"]) ? i["start_date"] : todayInBA().iso;
  return {
    kind: "classes",
    name: name.slice(0, 80),
    classType: typeof i["class_type"] === "string" && i["class_type"].trim() ? i["class_type"].trim().slice(0, 60) : null,
    weekdays,
    start,
    durationMinutes: clampInt(i["duration_minutes"], 10, 300, 60),
    capacity: clampInt(i["capacity"], 1, 500, 20),
    waitlistEnabled: i["waitlist_enabled"] !== false,
    coachId,
    room: typeof i["room"] === "string" && i["room"].trim() ? i["room"].trim().slice(0, 60) : null,
    startDate,
    weeks: clampInt(i["weeks"], 1, 52, 8),
    description: typeof i["description"] === "string" && i["description"].trim() ? i["description"].trim().slice(0, 500) : null,
  };
}

function toPracticeProposal(i: Record<string, unknown>, ctx: InstToguitoContext): PracticeProposal | null {
  const weekdays = validWeekdays(i["weekdays"]);
  const start = String(i["start"] ?? "");
  const end = String(i["end"] ?? "");
  const teamId = String(i["team_id"] ?? "");
  if (!weekdays || !HHMM.test(start) || !HHMM.test(end) || end <= start || !ctx.teams.some((t) => t.id === teamId)) return null;
  const startDate = typeof i["start_date"] === "string" && YMD.test(i["start_date"]) ? i["start_date"] : todayInBA().iso;
  return {
    kind: "practices",
    teamId,
    name: typeof i["name"] === "string" && i["name"].trim() ? i["name"].trim().slice(0, 80) : null,
    weekdays,
    start,
    end,
    place: typeof i["place"] === "string" && i["place"].trim() ? i["place"].trim().slice(0, 60) : null,
    startDate,
    weeks: clampInt(i["weeks"], 1, 52, 8),
    notes: typeof i["notes"] === "string" && i["notes"].trim() ? i["notes"].trim().slice(0, 500) : null,
  };
}

export const askInstitutionToguito = createServerFn({ method: "POST" })
  .middleware([withSession])
  .validator((data: { messages: InstToguitoMessage[]; context: InstToguitoContext }) => {
    const messages = (Array.isArray(data?.messages) ? data.messages : [])
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .slice(-MAX_MESSAGES)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    const c = data?.context;
    const list = (v: unknown) =>
      (Array.isArray(v) ? v : [])
        .filter((x): x is { id: string; name: string } => typeof x?.id === "string" && typeof x?.name === "string")
        .slice(0, 200)
        .map((x) => ({ id: x.id, name: x.name.slice(0, 80) }));
    const context: InstToguitoContext = {
      mode: c?.mode === "club" ? "club" : "gym",
      institutionName: String(c?.institutionName ?? "").slice(0, 80),
      canCreate: c?.canCreate === true,
      coaches: list(c?.coaches),
      teams: list(c?.teams),
    };
    return { messages, context };
  })
  .handler(async ({ data, context: session }): Promise<{ text: string; proposal?: ClassProposal | PracticeProposal }> => {
    void session; // signed-in users only
    const apiKey = process.env["ANTHROPIC_API_KEY"];
    if (!apiKey) return { text: "Toguito todavía no está conectado. Avisale a soporte." };
    const { messages, context } = data;
    const start = messages.findIndex((m) => m.role === "user");
    if (start < 0) return { text: "¿En qué te ayudo?" };
    try {
      const client = new Anthropic({ apiKey });
      const tools = context.canCreate ? [context.mode === "gym" ? CLASS_TOOL : PRACTICE_TOOL] : [];
      const response = await client.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 1024,
        system: systemPrompt(context),
        ...(tools.length ? { tools } : {}),
        messages: messages.slice(start),
      });
      const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
      const call = response.content.find((b) => b.type === "tool_use");
      if (call && call.type === "tool_use") {
        const input = (call.input ?? {}) as Record<string, unknown>;
        const proposal = call.name === "propose_classes" ? toClassProposal(input, context) : toPracticeProposal(input, context);
        if (proposal) return { text: text || "Te armé esto, revisalo y confirmá:", proposal };
        return { text: "No terminé de entender los datos. ¿Me decís de nuevo día, horario y " + (context.mode === "gym" ? "cupo?" : "equipo?") };
      }
      return { text: text || "No tengo una respuesta para eso ahora mismo." };
    } catch {
      return { text: "Tuve un problema para responder. Probá de nuevo en un momento." };
    }
  });

/** Dates (YYYY-MM-DD) for each weekday over `weeks` weeks, starting at `startDate` (inclusive). */
export function expandWeekly(startDate: string, weekdays: number[], weeks: number): string[] {
  const [y, m, d] = startDate.split("-").map(Number) as [number, number, number];
  const start = new Date(y, m - 1, d);
  const monday = new Date(start);
  monday.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const out: string[] = [];
  for (let w = 0; w < weeks; w++) {
    for (const wd of weekdays) {
      const dt = new Date(monday);
      dt.setDate(monday.getDate() + w * 7 + wd);
      if (dt < start) continue;
      out.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`);
    }
  }
  return out;
}

export const WEEKDAY_NAMES = DAYS;
