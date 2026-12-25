import { fetchTogoVideos } from "@/lib/togo-videos";
import { fetchOwnVideos } from "@/lib/coach-videos";

export type MovementPattern =
  | "Core"
  | "Sentadilla"
  | "Estocada"
  | "Bisagra"
  | "Empuje vertical"
  | "Empuje horizontal"
  | "Tracción vertical"
  | "Tracción horizontal"
  | "Isométricos"
  | "Pliométricos"
  | "DLO"
  | "Movilidad"
  | "Mixto"
  | "Auxiliar MMSS"
  | "Auxiliar MMII"
  // Coaches can add their own patterns.
  | (string & {});

export type Laterality = "Bilateral" | "Unilateral" | "No especificar";

export type LibraryExercise = {
  name: string;
  pattern: MovementPattern;
  equipment: string;
  laterality: Laterality;
  source: "TOGO" | "Coach";
  videoUrl?: string;
};

export function youtubeVideoId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  return m ? m[1]! : null;
}

export function youtubeThumbnail(url: string): string | null {
  const id = youtubeVideoId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}

export function youtubeEmbedUrl(url: string): string | null {
  const id = youtubeVideoId(url);
  return id ? `https://www.youtube.com/embed/${id}?autoplay=1` : null;
}

/** Muted, controls-less, looping, starts at 2s to skip YouTube's title-card flash — for hover-preview thumbnails. */
export function youtubePreviewUrl(url: string): string | null {
  const id = youtubeVideoId(url);
  if (!id) return null;
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    controls: "0",
    modestbranding: "1",
    rel: "0",
    fs: "0",
    disablekb: "1",
    iv_load_policy: "3",
    start: "2",
    loop: "1",
    playlist: id,
  });
  return `https://www.youtube.com/embed/${id}?${params.toString()}`;
}

/** Nombre registrado de la cuenta: coach individual, marca o club. */
export const COACH_BADGE = "Pablo R.";

export const sourceLabel = (source: LibraryExercise["source"]) =>
  source === "TOGO" ? "TOGO" : COACH_BADGE;

const byNameEs = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" });

/** Patterns A→Z ("Todos" first, for the filters). */
export const MOVEMENT_PATTERNS = [
  "Todos",
  ...[
    "Auxiliar MMII",
    "Auxiliar MMSS",
    "Bisagra",
    "Core",
    "DLO",
    "Empuje horizontal",
    "Empuje vertical",
    "Estocada",
    "Isométricos",
    "Mixto",
    "Movilidad",
    "Pliométricos",
    "Sentadilla",
    "Tracción horizontal",
    "Tracción vertical",
  ].sort(byNameEs),
];

const byName = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" });

/** Equipment, in alphabetical order ("Todo" first, for the filters). */
export const EQUIPMENT_OPTIONS = [
  "Todo",
  ...[
    "Balón medicinal",
    "Bandas",
    "Bandas de resistencia",
    "Barra",
    "Bosu",
    "Cajón",
    "Disco",
    "Escalera / conos",
    "Fitball",
    "Kettlebell",
    "Landmine",
    "Mancuernas",
    "Máquinas",
    "Sin equipamiento",
    "Poleas",
    "Sandbag",
    "Trineo",
    "TRX / suspensión",
  ].sort(byName),
];

/** An exercise can use several pieces of equipment, saved together as "Barra, Mancuernas". */
export const splitEquipment = (v: string | null | undefined): string[] => (v ?? "").split(/\s*,\s*/).map((x) => x.trim()).filter(Boolean);
export const joinEquipment = (list: string[]) => [...new Set(list.map((x) => x.trim()).filter(Boolean))].join(", ");
/** Whether an exercise uses this piece of equipment (filters). */
export const usesEquipment = (v: string | null | undefined, piece: string) => splitEquipment(v).some((x) => x.toLowerCase() === piece.toLowerCase());

/** Equipment for a form: the list above plus custom values already in use (coaches can add their own), A→Z. */
export const equipmentChoices = (...extra: (string | null | undefined)[]) => {
  const base = EQUIPMENT_OPTIONS.filter((e) => e !== "Todo");
  const more = extra.flatMap((e) => splitEquipment(e)).filter((e) => !base.includes(e));
  return [...base, ...new Set(more)].sort(byName);
};

/** Patterns for a form: the list above plus the coach's own ones in use. */
export const patternChoices = (...extra: (string | null | undefined)[]) => {
  const base = MOVEMENT_PATTERNS.filter((p) => p !== "Todos");
  const more = [...new Set(extra.filter((p): p is string => !!p && !base.includes(p)))];
  return [...base, ...more].sort(byName);
};

export const LATERALITY_OPTIONS = ["Todos", "Bilateral", "No especificar", "Unilateral"];

/** Real exercise picker list: TOGO's catalog + the coach's own library (same content as /biblioteca). */
/** TOGO's shared library only (readable without signing in): used by the landing's try-it editor. */
export async function fetchTogoLibrary(): Promise<LibraryExercise[]> {
  const togo = await fetchTogoVideos();
  return togo
    .filter((v) => v.pattern)
    .map((v) => ({
      name: v.name,
      pattern: v.pattern as MovementPattern,
      equipment: v.equipment || "Sin equipamiento",
      laterality: (v.laterality as Laterality) || "Bilateral",
      source: "TOGO",
      ...(v.videoUrl ? { videoUrl: v.videoUrl } : {}),
    }));
}

export async function fetchLibraryExercises(coachId: string): Promise<LibraryExercise[]> {
  const [togo, own] = await Promise.all([fetchTogoVideos(), fetchOwnVideos(coachId)]);
  const togoItems: LibraryExercise[] = togo
    .filter((v) => v.pattern)
    .map((v) => ({
      name: v.name,
      pattern: v.pattern as MovementPattern,
      equipment: v.equipment || "Sin equipamiento",
      laterality: (v.laterality as Laterality) || "Bilateral",
      source: "TOGO",
      ...(v.videoUrl ? { videoUrl: v.videoUrl } : {}),
    }));
  const ownItems: LibraryExercise[] = own
    .filter((v) => v.pattern)
    .map((v) => ({
      name: v.name,
      pattern: v.pattern as MovementPattern,
      equipment: v.equipment || "Sin equipamiento",
      laterality: (v.laterality as Laterality) || "Bilateral",
      source: "Coach",
      ...(v.videoUrl ? { videoUrl: v.videoUrl } : {}),
    }));
  return [...ownItems, ...togoItems];
}

export const PICKER_PATTERN_CHIPS = MOVEMENT_PATTERNS;

export async function createLibraryExercise(
  coachId: string,
  input: { name: string; pattern: MovementPattern; equipment: string; laterality: Laterality; videoUrl?: string },
): Promise<LibraryExercise> {
  const { createCoachVideo } = await import("@/lib/coach-videos");
  await createCoachVideo(coachId, {
    name: input.name,
    pattern: input.pattern,
    equipment: input.equipment,
    laterality: input.laterality,
    description: "",
    videoUrl: input.videoUrl ?? "",
    shared: false,
  });
  return { name: input.name, pattern: input.pattern, equipment: input.equipment, laterality: input.laterality, source: "Coach" };
}
