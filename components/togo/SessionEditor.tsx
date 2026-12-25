import { toast } from "sonner";
import { Select } from "@/components/togo/Dropdown";
import { NAME_TAKEN_MSG, isNameTaken, uniqueName } from "@/lib/unique-name";
import { useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Link2,
  Unlink,
  Pencil,
  Play,
  Plus,
  Settings2,
  Trash2,
  Trophy,
  Upload,
  X,
} from "@/components/togo/icons";
import { Sidebar } from "@/components/togo/Sidebar";
import { ExercisePickerPanel } from "@/components/togo/ExercisePickerPanel";
import {
  CircuitModal,
  circuitTimerLabel,
  emptyCircuitConfig,
  type CircuitConfig,
} from "@/components/togo/CircuitModal";
import { fetchLibraryExercises, youtubeThumbnail, youtubeEmbedUrl, youtubeVideoId, type LibraryExercise } from "@/lib/exercise-data";
import { loadYoutubeIframeApi } from "@/lib/youtube-player";
import { isUploadedVideo } from "@/lib/exercise-video-upload";
import { VideoStill } from "@/components/togo/VideoStill";
import { supabase } from "@/lib/supabase";
import { getCoachId } from "@/lib/programs";
import { fetchSessionTemplate, fetchSessionTemplates, createSessionTemplate, updateSessionTemplate } from "@/lib/session-templates";
import { createCircuitTemplate, fetchCircuitTemplates } from "@/lib/circuit-templates";
import { circuitAt, interleaveCircuits } from "@/lib/circuit-order";

/** A circuit without its place in this session (for the library and for comparing with it). */
const withoutAt = (c: CircuitConfig): CircuitConfig => { const { at: _at, ...rest } = c; return rest; };
import { CircuitPickerModal } from "./CircuitPickerModal";
import { RecipientButton, RecipientPicker, type TeamPlayer } from "./RecipientPicker";
import type { LabSession, Ex } from "@/components/togo/LabSessions";
import {
  fetchAthleteSessionById,
  insertAthleteSession,
  updateAthleteSession,
  fetchExerciseHistory,
  fetchAthleteWeekStatus,
  fetchAthleteWeekSessions,
  type WeekDaySessionRef,
  type ExerciseHistoryPoint,
} from "@/lib/athlete-sessions";
import { fetchTeamSessionGroup, addTeamSession, patchTeamSessionGroup, fetchTeamWeekStatus, fetchTeamWeekSessions, setTeamSessionRecipients, fetchTeamPlayers } from "@/lib/team-sessions";
import { fetchProgramSession, fetchProgramMeta, upsertProgramSession, fetchProgramSessionDays } from "@/lib/program-canvas";
import type { DaySession } from "@/components/togo/AthleteSessionCard";


/**
 * Session editor (moved from routes/sesiones.$sessionId.tsx so the landing can embed it). The route passes
 * its URL search/params; the landing passes `demo`, which loads a sample session, hides saving/publishing
 * and never touches the database.
 */

export type SessionSearch = {
  athleteId?: string;
  teamId?: string;
  programId?: string;
  week?: string;
  day?: string;
  slot?: string;
  date?: string;
};

const letterAt = (i: number) => String.fromCharCode(65 + i);

function NumInput({
  value,
  onChange,
  allowMax = false,
  style,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  allowMax?: boolean;
  style?: React.CSSProperties;
  placeholder?: string | undefined;
  "aria-label"?: string | undefined;
}) {
  const isMax = value === "MÁX";
  return (
    <input
      {...rest}
      inputMode="numeric"
      value={value}
      className="outline-none"
      style={{
        ...style,
        ...(isMax ? { fontWeight: 400, color: "#111827" } : null),
      }}
      onKeyDown={(e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const k = e.key;
        if (k.length > 1) return;
        if (allowMax && (k === "m" || k === "M")) {
          e.preventDefault();
          onChange("MÁX");
          return;
        }
        if (!/[0-9.,]/.test(k)) {
          e.preventDefault();
          return;
        }
        if (isMax) {
          e.preventDefault();
          onChange(k === "," ? "." : k);
        }
      }}
      onChange={(e) => {
        const v = e.target.value;
        if (v === "MÁX") return;
        onChange(v.replace(/,/g, ".").replace(/[^0-9.]/g, ""));
      }}
    />
  );
}

function ExerciseVideoThumb({ name, videoUrl, onPlay }: { name: string; videoUrl: string | undefined; onPlay: (embedUrl: string) => void }) {
  const [hover, setHover] = useState(false);
  const [ready, setReady] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoId = videoUrl ? youtubeVideoId(videoUrl) : null;

  useEffect(() => {
    if (!hover || !videoId || !containerRef.current) { setReady(false); return; }
    // YT.Player replaces its target element with its own <iframe>, which would otherwise
    // fight React's reconciliation if we handed it our own ref'd node directly — so give it
    // a plain DOM node React never created/tracks, nested inside our real container.
    const mount = document.createElement("div");
    mount.style.width = "100%";
    mount.style.height = "100%";
    containerRef.current.appendChild(mount);
    let cancelled = false;
    let player: any = null;
    loadYoutubeIframeApi().then((YT) => {
      if (cancelled) return;
      player = new YT.Player(mount, {
        width: 120,
        height: 76,
        videoId,
        playerVars: {
          autoplay: 1, mute: 1, controls: 0, modestbranding: 1, rel: 0, fs: 0,
          disablekb: 1, iv_load_policy: 3, start: 3, playsinline: 1,
        },
        events: {
          onReady: (e: any) => {
            if (cancelled) return;
            const iframe = e.target.getIframe?.();
            if (iframe) { iframe.style.width = "100%"; iframe.style.height = "100%"; }
          },
          onStateChange: (e: any) => {
            if (cancelled) return;
            if (e.data === 1) setReady(true); // playing
            if (e.data === 0) { e.target.seekTo(3, true); e.target.playVideo(); } // ended -> manual loop, no YT bumper
          },
        },
      });
    });
    return () => {
      cancelled = true;
      setReady(false);
      player?.destroy?.();
      mount.remove();
    };
  }, [hover, videoId]);

  if (!videoUrl) {
    return (
      <div className="flex shrink-0 flex-col items-center justify-center gap-1" style={{ width: 120, height: 76, borderRadius: 8, backgroundColor: "#E2E8F0" }}>
        <Play size={24} color="#94A3B8" />
        <span className="text-[11px]" style={{ color: "#94A3B8" }}>Sin video</span>
      </div>
    );
  }
  if (isUploadedVideo(videoUrl)) {
    return (
      <button
        type="button"
        onClick={() => onPlay(videoUrl)}
        aria-label={`Reproducir video de ${name}`}
        className="relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden"
        style={{ width: 120, height: 76, borderRadius: 8, backgroundColor: "#111827", border: "none", padding: 0 }}
      >
        <VideoStill url={videoUrl} />
        <span className="relative flex items-center justify-center rounded-full" style={{ width: 32, height: 32, backgroundColor: "rgba(0,0,0,0.55)" }}>
          <Play size={16} color="#FFFFFF" />
        </span>
      </button>
    );
  }
  const thumb = youtubeThumbnail(videoUrl);
  const embed = youtubeEmbedUrl(videoUrl);
  return (
    <button
      type="button"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={() => embed && onPlay(embed)}
      aria-label={`Reproducir video de ${name}`}
      className="relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden"
      style={{ width: 120, height: 76, borderRadius: 8, backgroundColor: "#111827", border: "none", padding: 0 }}
    >
      {hover ? (
        <div ref={containerRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: ready ? 1 : 0 }} />
      ) : null}
      {!(hover && ready) ? (
        <>
          <div style={{ position: "absolute", inset: 0, backgroundImage: thumb ? `url(${thumb})` : undefined, backgroundSize: "cover", backgroundPosition: "center" }} />
          <span className="relative flex items-center justify-center rounded-full" style={{ width: 32, height: 32, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <Play size={16} color="#FFFFFF" />
          </span>
        </>
      ) : null}
    </button>
  );
}

function ChainConnector({ onClick }: { onClick: () => void }) {
  return (
    <div className="flex items-center justify-center" style={{ padding: "2px 0" }}>
      <button
        type="button"
        onClick={onClick}
        aria-label="Encadenar ejercicios"
        className="group/chain flex cursor-pointer items-center text-[#CBD5E1] transition-colors hover:text-[#6366F1]"
        style={{ gap: 4 }}
      >
        <Link2 size={14} />
        <span className="text-[11px]">Superset</span>
      </button>
    </div>
  );
}

const repsUnitOptions = ["Reps", "Segundos", "Metros", "Calorías", "Distancia"];
const weightUnitOptions = ["kg", "lb", "% 1RM", "RPE", "Altura (cm)", "Tiempo (min:ss)", "Ninguna"];
const extraVarOptions = [
  { value: "RIR", label: "RIR (Reps en reserva)" },
  { value: "RPE", label: "RPE (Esfuerzo percibido)" },
  { value: "Tempo", label: "Tempo (ej: 3-1-2)" },
  { value: "% 1RM", label: "% 1RM" },
];
const restOptions = ["30s", "60s", "90s", "120s", "Custom"];
const microRestOptions = ["15s", "30s", "45s"];

type ExState = {
  series: { weight: string; reps: string }[];
  notes: string;
  rest: string;
  microRest: string | null;
};
type ExMeta = { id: string; name: string };
type Units = { reps: string; weight: string };
type Extra = { name: string; values: string[] };

function groupsFromChain(chain: boolean[]): number[][] {
  const groups: number[][] = [];
  chain.forEach((c, i) => {
    if (c && groups.length) groups[groups.length - 1]!.push(i);
    else groups.push([i]);
  });
  return groups;
}

function chainFromGroups(groups: number[][], count: number): boolean[] {
  const chain = new Array(count).fill(false);
  groups.forEach((g) => g.forEach((idx, pos) => { if (pos > 0) chain[idx] = true; }));
  return chain;
}

/** Lab templates only support two buckets (A = standalone, B = one shared superset). */
function groupsFromAB(exs: Ex[]): number[][] {
  const groups: number[][] = [];
  let bIdx = -1;
  exs.forEach((e, i) => {
    if (e.group === "B") {
      if (bIdx === -1) { bIdx = groups.length; groups.push([i]); }
      else groups[bIdx]!.push(i);
    } else groups.push([i]);
  });
  return groups;
}
function abFromGroups(groups: number[][], count: number): ("A" | "B")[] {
  const labels: ("A" | "B")[] = new Array(count).fill("A");
  groups.forEach((g) => { if (g.length > 1) g.forEach((i) => { labels[i] = "B"; }); });
  return labels;
}

function blankExState(reps = "10", weight = ""): ExState {
  return { series: [{ reps, weight }, { reps, weight }, { reps, weight }], notes: "", rest: "90s", microRest: null };
}

export type LoadedExercise = {
  id: string;
  name: string;
  chain: boolean;
  series: { weight: string; reps: string }[];
  notes: string;
  rest: string;
  microRest: string | null;
  repsUnit: string;
  weightUnit: string;
  extras: Extra[];
};

function loadedFromCalEx(e: {
  id: string; name: string; chain: boolean; series?: { weight: string; reps: string }[];
  reps?: string; weight?: string; sets?: string; notes?: string; rest?: string;
  microRest?: string | null; repsUnit?: string; weightUnit?: string; extras?: Extra[];
}): LoadedExercise {
  const series = e.series && e.series.length ? e.series : Array.from({ length: Math.max(1, Number(e.sets) || 3) }, () => ({ reps: e.reps ?? "10", weight: e.weight ?? "" }));
  return {
    id: e.id,
    name: e.name,
    chain: e.chain,
    series,
    notes: e.notes ?? "",
    rest: e.rest ?? "90s",
    microRest: e.microRest ?? null,
    repsUnit: e.repsUnit ?? "Reps",
    weightUnit: e.weightUnit ?? "kg",
    extras: e.extras ?? [],
  };
}

function uid() {
  return crypto.randomUUID();
}

const WEEK_LABELS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];

function weekDates(anchorDate: string): { label: string; dateKey: string; dayNum: number }[] {
  const anchor = new Date(`${anchorDate}T00:00:00`);
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      label: WEEK_LABELS[i]!,
      dateKey: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      dayNum: d.getDate(),
    };
  });
}

function relativeDay(iso: string): string {
  const diffDays = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (diffDays <= 0) return "hoy";
  if (diffDays === 1) return "ayer";
  return `hace ${diffDays} días`;
}

/** Simple, real (not AI) progressive-overload nudge: a modest bump on the last top set. */
function suggestNextLoad(last: ExerciseHistoryPoint): string | null {
  const w = Number(last.weight);
  if (Number.isNaN(w) || w <= 0) return null;
  const next = Math.round((w * 1.03) / 2.5) * 2.5;
  if (next <= w) return null;
  return `Tu última serie top fue ${last.weight}kg × ${last.reps}. Podrías probar ${next}kg × ${last.reps} para sobrecarga progresiva.`;
}

/** Sample session for the landing's try-it demo: nothing loads from or saves to the database. */
export type SessionEditorDemo = {
  name: string;
  exercises: LoadedExercise[];
  library: LibraryExercise[];
  /** Height of the editor box; the app version fills the viewport instead. */
  height: number;
  /** Plan for a sample athlete: shows their week, exercise history and load suggestion like the real thing. */
  athlete?: {
    name: string;
    date: string;
    weekStatus: Record<string, DaySession["status"]>;
    /** Days whose only session is a field (cardio) session, drawn grey like in the real editor. */
    fieldDays?: string[];
    history: Record<string, { last: ExerciseHistoryPoint | null; pr: ExerciseHistoryPoint | null }>;
  };
};

export function SessionEditor({
  search,
  sessionId,
  demo,
}: {
  search: SessionSearch;
  sessionId: string;
  demo?: SessionEditorDemo | undefined;
}) {
  const params = { sessionId };
  const navigate = useNavigate();

  const mode: "athlete" | "team" | "program" | "lab" = demo
    ? demo.athlete
      ? "athlete"
      : "lab"
    : search.teamId
    ? "team"
    : search.programId
      ? "program"
      : search.athleteId
        ? "athlete"
        : "lab";
  const isNew = params.sessionId === "nueva" || params.sessionId === "canvas";

  const [coachId, setCoachId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [recordId, setRecordId] = useState<string | null>(isNew ? null : params.sessionId);

  const [headerLabel, setHeaderLabel] = useState("");
  const [headerSub, setHeaderSub] = useState("");

  const goBack = () => {
    if (mode === "team") navigate({ to: "/equipos", search: { equipo: search.teamId } });
    else if (mode === "athlete") navigate({ to: "/atletas/$athleteId", params: { athleteId: search.athleteId! } });
    else navigate({ to: "/lab" });
  };

  const [sessionName, setSessionName] = useState("");
  const [status, setStatus] = useState<DaySession["status"]>("draft");
  const [category, setCategory] = useState<LabSession["category"]>("Fuerza");

  const [activeExercise, setActiveExercise] = useState(0);
  const [exercises, setExercises] = useState<ExMeta[]>([]);
  const [exStates, setExStates] = useState<ExState[]>([]);
  const [units, setUnits] = useState<Units[]>([]);
  const [extras, setExtras] = useState<Extra[][]>([]);
  const [groups, setGroups] = useState<number[][]>([]);
  const [customCircuits, setCustomCircuits] = useState<CircuitConfig[]>([]);
  // Team sessions: who gets it (null = the whole team).
  const [teamPlayers, setTeamPlayers] = useState<TeamPlayer[]>([]);
  const [recipientIds, setRecipientIds] = useState<string[] | null>(null);
  const [originalRecipients, setOriginalRecipients] = useState<string[] | null>(null);
  const [recipientOpen, setRecipientOpen] = useState(false);
  useEffect(() => {
    if (!originalRecipients || !teamPlayers.length) return;
    const all = teamPlayers.every((p) => originalRecipients.includes(p.id));
    setRecipientIds(all ? null : originalRecipients.filter((id) => teamPlayers.some((p) => p.id === id)));
  }, [originalRecipients, teamPlayers]);
  const [circuitPickerOpen, setCircuitPickerOpen] = useState(false);
  /** Signatures of the circuits in the coach's library, to show "Guardado" on circuits already saved. */
  const [savedCircuitSigs, setSavedCircuitSigs] = useState<Set<string>>(new Set());
  const [libraryCircuitNames, setLibraryCircuitNames] = useState<string[]>([]);
  /** Lab templates: names of the coach's other Lab sessions (a template's name must be unique). */
  const [otherTemplateNames, setOtherTemplateNames] = useState<string[]>([]);
  const [savingCircuit, setSavingCircuit] = useState<number | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [circuitOpen, setCircuitOpen] = useState(false);
  const [editingCircuit, setEditingCircuit] = useState<number | null>(null);
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);
  const [confirmDeleteCircuit, setConfirmDeleteCircuit] = useState<number | null>(null);
  const [editingDesc, setEditingDesc] = useState<number | null>(null);
  const circuitRefs = useRef<(HTMLElement | null)[]>([]);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const [history, setHistory] = useState<{ last: ExerciseHistoryPoint | null; pr: ExerciseHistoryPoint | null } | null>(null);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [videoModal, setVideoModal] = useState<string | null>(null);
  const [realDate, setRealDate] = useState<string | null>(null);
  const [weekStatus, setWeekStatus] = useState<Record<string, DaySession["status"]>>({});
  const [weekSessions, setWeekSessions] = useState<Record<string, WeekDaySessionRef[]>>({});
  const [programWeeks, setProgramWeeks] = useState(2);
  const [programDays, setProgramDays] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!coachId) return;
    fetchLibraryExercises(coachId).then(setLibrary);
    fetchCircuitTemplates(coachId).then((list) => {
      setSavedCircuitSigs(new Set(list.map((t) => JSON.stringify(withoutAt(t.config)))));
      setLibraryCircuitNames(list.map((t) => t.config.name));
    });
  }, [coachId]);

  const videoByName = new Map(library.filter((e) => e.videoUrl).map((e) => [e.name.trim().toLowerCase(), e.videoUrl!]));
  const libraryByName = new Map(library.map((e) => [e.name.trim().toLowerCase(), e]));

  const activeExerciseAlternatives = (() => {
    const current = exercises[activeExercise];
    if (!current) return [];
    const lib = libraryByName.get(current.name.trim().toLowerCase());
    if (!lib) return [];
    const seen = new Set([current.name.trim().toLowerCase()]);
    const out: LibraryExercise[] = [];
    for (const e of library) {
      const key = e.name.trim().toLowerCase();
      if (seen.has(key)) continue;
      if (e.pattern === lib.pattern && e.equipment !== lib.equipment) {
        seen.add(key);
        out.push(e);
      }
    }
    return out.sort((a, b) => (a.equipment === "Sin equipamiento" ? -1 : b.equipment === "Sin equipamiento" ? 1 : 0)).slice(0, 4);
  })();

  const activeExerciseName = exercises[activeExercise]?.name;
  useEffect(() => {
    if (demo) {
      const h = activeExerciseName ? demo.athlete?.history[activeExerciseName.trim().toLowerCase()] : undefined;
      setHistory(h ?? null);
      return;
    }
    if (mode !== "athlete" || !search.athleteId || !activeExerciseName) { setHistory(null); return; }
    let cancelled = false;
    fetchExerciseHistory(search.athleteId, activeExerciseName, recordId ?? undefined).then((h) => {
      if (!cancelled) setHistory(h);
    });
    return () => { cancelled = true; };
  }, [mode, search.athleteId, activeExerciseName, recordId]);

  const applyLoaded = (name: string, items: LoadedExercise[], circuits: CircuitConfig[]) => {
    setExercises(items.map((e) => ({ id: e.id, name: e.name })));
    setExStates(items.map((e) => ({ series: e.series, notes: e.notes, rest: e.rest, microRest: e.microRest })));
    setUnits(items.map((e) => ({ reps: e.repsUnit, weight: e.weightUnit })));
    setExtras(items.map((e) => e.extras));
    setGroups(groupsFromChain(items.map((e) => e.chain)));
    setCustomCircuits(circuits.map((c) => ({ ...c })));
    setSessionName(name);
    setActiveExercise(0);
  };

  useEffect(() => {
    if (demo) {
      setLibrary(demo.library);
      setHeaderLabel("Fuerza");
      if (demo.athlete) {
        setHeaderSub(demo.athlete.name);
        setRealDate(demo.athlete.date);
        setWeekStatus(demo.athlete.weekStatus);
        setWeekSessions(
          Object.fromEntries((demo.athlete.fieldDays ?? []).map((d) => [d, [{ id: `demo-${d}`, status: "published", field: true }]])),
        );
      }
      applyLoaded(demo.name, demo.exercises, []);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const cid = await getCoachId();
      if (cancelled) return;
      setCoachId(cid);
      if (!cid) { setLoading(false); return; }

      if (mode === "lab") {
        if (!isNew) {
          const tpl = await fetchSessionTemplate(params.sessionId);
          if (tpl) {
            setRecordId(tpl.id);
            setCategory(tpl.category);
            if (cid) fetchSessionTemplates(cid).then((all) => setOtherTemplateNames(all.filter((t) => t.id !== tpl.id).map((t) => t.name)));
            setHeaderLabel(tpl.category);
            applyLoaded(
              tpl.name,
              tpl.exercises.map((e, i, arr) => loadedFromCalEx({ ...e, chain: groupsFromAB(arr).some((g) => g.includes(i) && g[0] !== i) })),
              tpl.circuits,
            );
          }
        } else {
          setHeaderLabel("Fuerza");
          setSessionName("Nueva sesión");
          if (cid) fetchSessionTemplates(cid).then((all) => {
            const names = all.map((t) => t.name);
            setOtherTemplateNames(names);
            setSessionName(uniqueName("Nueva sesión", names));
          });
        }
      } else if (mode === "team") {
        const { data: team } = await supabase.from("teams").select("name").eq("id", search.teamId!).single();
        setHeaderSub(team?.name ?? "Equipo");
        let date = search.date ?? new Date().toISOString().slice(0, 10);
        if (!isNew) {
          const group = await fetchTeamSessionGroup(params.sessionId);
          if (group) {
            setRecordId(group.id);
            setStatus(group.status);
            setOriginalRecipients(group.athleteIds);
            date = group.date;
            applyLoaded(group.name, group.items.map((e) => loadedFromCalEx(e)), group.circuits);
          }
        } else {
          setSessionName(""); // calendar sessions don't need a name
        }
        setRealDate(date);
        fetchTeamPlayers(search.teamId!).then(setTeamPlayers);
        fetchTeamWeekStatus(search.teamId!, date).then(setWeekStatus);
        fetchTeamWeekSessions(search.teamId!, date).then(setWeekSessions);
      } else if (mode === "athlete") {
        const { data: athlete } = await supabase.from("athletes").select("full_name").eq("id", search.athleteId!).single();
        setHeaderSub(athlete?.full_name ?? "Atleta");
        let date = search.date ?? new Date().toISOString().slice(0, 10);
        if (!isNew) {
          const s = await fetchAthleteSessionById(params.sessionId);
          if (s) {
            setRecordId(s.id);
            setStatus(s.status);
            date = s.date;
            applyLoaded(s.name, s.items.map((e) => loadedFromCalEx(e)), s.circuits);
          }
        } else {
          setSessionName(""); // calendar sessions don't need a name
        }
        setRealDate(date);
        fetchAthleteWeekStatus(search.athleteId!, date).then(setWeekStatus);
        fetchAthleteWeekSessions(search.athleteId!, date).then(setWeekSessions);
      } else if (mode === "program") {
        const meta = await fetchProgramMeta(search.programId!);
        setHeaderSub(meta?.name ?? "Programa");
        setProgramWeeks(meta?.weeks ?? 2);
        const week = Number(search.week ?? 0);
        const day = Number(search.day ?? 0);
        setHeaderLabel(`Semana ${week + 1} · Día ${day + 1}`);
        const [ps, days] = await Promise.all([
          fetchProgramSession(search.programId!, week, day, Number(search.slot ?? 0)),
          fetchProgramSessionDays(search.programId!),
        ]);
        setProgramDays(days);
        if (ps) {
          applyLoaded(
            ps.name || "",
            ps.exercises.map((e) => loadedFromCalEx({ ...e, chain: e.chained })),
            ps.circuits ?? [],
          );
        } else {
          setSessionName(""); // calendar sessions don't need a name
        }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blockLabels: string[] = [];
  // One letter per step, top to bottom: exercise blocks (A1, A2…) and circuits share the sequence, like the athlete sees it.
  const circuitLabels: string[] = [];
  interleaveCircuits(groups, customCircuits).forEach((step, k) => {
    if (step.kind === "group") step.group.forEach((exIdx, pos) => { blockLabels[exIdx] = `${letterAt(k)}${pos + 1}`; });
    else circuitLabels[step.ci] = letterAt(k);
  });

  const totalExercises = exercises.length + customCircuits.reduce((acc, c) => acc + c.exercises.length, 0);
  const circuitMinutes = (c: CircuitConfig) => {
    if (c.type === "AMRAP") return c.amrapSeconds / 60;
    if (c.type === "EMOM") return (c.emomInterval * c.emomRounds) / 60;
    if (c.type === "TABATA") return ((c.work + c.rest) * c.tabataRounds * (c.tabataAlternate ? Math.max(1, c.exercises.length) : 1)) / 60;
    return 10;
  };
  const rawMinutes = exStates.reduce((acc, st) => acc + st.series.length * 3, 0) + customCircuits.reduce((acc, c) => acc + circuitMinutes(c), 0);
  const estimatedMinutes = Math.max(5, Math.round(rawMinutes / 5) * 5);

  /** Blocks after block `gi` changed by `delta`: circuits placed after it move with them. */
  const shiftCircuits = (gi: number, delta: number) => {
    if (!delta) return;
    setCustomCircuits((prev) => prev.map((c) => (c.at !== undefined && c.at > gi ? { ...c, at: Math.max(gi + 1, c.at + delta) } : c)));
  };
  const chainGroups = (gi: number) => {
    setGroups((prev) => {
      if (gi < 0 || gi + 1 >= prev.length) return prev;
      const next = prev.map((g) => [...g]);
      const merged = [...next[gi]!, ...next[gi + 1]!];
      next.splice(gi, 2, merged);
      return next;
    });
    shiftCircuits(gi, -1);
  };
  const unchainGroup = (gi: number) => {
    setGroups((prev) => {
      const next = prev.map((g) => [...g]);
      const singles = next[gi]!.map((i) => [i]);
      next.splice(gi, 1, ...singles);
      return next;
    });
    shiftCircuits(gi, (groups[gi]?.length ?? 1) - 1);
  };

  const addExerciseFromLibrary = (lib: LibraryExercise) => {
    if (activeBlockId?.startsWith("custom-")) {
      const ci = Number(activeBlockId.slice(7));
      setCustomCircuits((prev) =>
        prev.map((c, i) => (i === ci ? { ...c, exercises: [...c.exercises, { name: lib.name, reps: "", weight: "", unit: "kg" as const }] } : c)),
      );
      return;
    }
    setExercises((prev) => [...prev, { id: uid(), name: lib.name }]);
    setExStates((prev) => [...prev, blankExState()]);
    setUnits((prev) => [...prev, { reps: "Reps", weight: "kg" }]);
    setExtras((prev) => [...prev, []]);
    // New exercises always go last: the coach builds the session from first to last (chain them afterwards).
    const newIdx = exercises.length;
    setGroups((prev) => [...prev.map((g) => [...g]), [newIdx]]);
    setActiveExercise(newIdx);
    setTimeout(() => sectionRefs.current[newIdx]?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const defaultCircuitDescription = (c: CircuitConfig): string => {
    switch (c.type) {
      case "AMRAP": return "Completá la mayor cantidad de rondas posibles en el tiempo indicado. Mantené buena técnica en cada rep. Anotá cuántas rondas completás al terminar.";
      case "EMOM": return "Al inicio de cada minuto, completá los ejercicios indicados. El tiempo que sobre en ese minuto es tu descanso. Si no terminás en el minuto, descansá al siguiente y retomá.";
      case "TABATA": return `Trabajá ${c.work}s y descansá ${c.rest}s, alternando los ejercicios durante ${c.tabataRounds} rondas. Mantené intensidad alta en los períodos de trabajo.`;
      case "ASAP": return "Completá todos los ejercicios de la lista lo más rápido posible, sin sacrificar la técnica. Tu tiempo se registra al terminar la última rep.";
      default: return "";
    }
  };

  const submitCircuit = (config: CircuitConfig) => {
    const withDefaults = editingCircuit === null && !config.description ? { ...config, description: defaultCircuitDescription(config) } : config;
    setCustomCircuits((prev) => (editingCircuit === null
      ? [...prev, { ...withDefaults, at: groups.length }]
      : prev.map((c, i) => (i === editingCircuit ? (c.at !== undefined ? { ...withDefaults, at: c.at } : withoutAt(withDefaults)) : c))));
    setCircuitOpen(false);
    setEditingCircuit(null);
  };
  const setCircuitDescription = (ci: number, description: string) => setCustomCircuits((prev) => prev.map((c, i) => (i === ci ? { ...c, description } : c)));
  const renameCircuit = (ci: number, name: string) => setCustomCircuits((prev) => prev.map((c, i) => (i === ci ? { ...c, name: name.trim() || c.name } : c)));
  /** "Agregar circuito": pick one already built (library / Lab) or create a new one. The demo goes straight to new. */
  const startAddCircuit = () => {
    setEditingCircuit(null);
    if (demo || !coachId) setCircuitOpen(true);
    else setCircuitPickerOpen(true);
  };
  const addExistingCircuit = (config: CircuitConfig) => {
    // Same circuit added twice to one session gets "Nombre 2" so names stay unique.
    setCustomCircuits((prev) => [...prev, { ...structuredClone(withoutAt(config)), name: uniqueName(config.name || "Circuito", prev.map((c) => c.name)), at: groups.length }]);
    setCircuitPickerOpen(false);
    toast.success(`"${config.name || "Circuito"}" agregado a la sesión`);
  };
  const saveCircuitToLibrary = async (ci: number) => {
    const c = customCircuits[ci];
    if (!c || !coachId) return;
    setSavingCircuit(ci);
    try {
      await createCircuitTemplate(coachId, withoutAt(c));
      setSavedCircuitSigs((prev) => new Set(prev).add(JSON.stringify(withoutAt(c))));
      setLibraryCircuitNames((prev) => [...prev, c.name]);
      toast.success("Circuito guardado: lo vas a encontrar en Lab → Bloques");
    } catch {
      toast.error("No se pudo guardar el circuito");
    } finally {
      setSavingCircuit(null);
    }
  };
  const openPickerFor = (blockId: string | null) => { setActiveBlockId(blockId); setPickerOpen(true); };

  const removeExercise = (exIdx: number) => {
    const gi = groups.findIndex((g) => g.includes(exIdx));
    if (gi >= 0 && groups[gi]!.length === 1) setCustomCircuits((prev) => prev.map((c) => (c.at !== undefined && c.at > gi ? { ...c, at: c.at - 1 } : c)));
    setExercises((prev) => prev.filter((_, i) => i !== exIdx));
    setExStates((prev) => prev.filter((_, i) => i !== exIdx));
    setUnits((prev) => prev.filter((_, i) => i !== exIdx));
    setExtras((prev) => prev.filter((_, i) => i !== exIdx));
    setGroups((prev) => prev.map((g) => g.filter((i) => i !== exIdx).map((i) => (i > exIdx ? i - 1 : i))).filter((g) => g.length > 0));
    setActiveExercise((prev) => Math.max(0, Math.min(prev > exIdx ? prev - 1 : prev, exercises.length - 2)));
  };
  const removeCircuit = (ci: number) => {
    setCustomCircuits((prev) => prev.filter((_, i) => i !== ci));
    setConfirmDeleteCircuit(null);
    circuitRefs.current.splice(ci, 1);
  };
  const removeCircuitExercise = (ci: number, i: number) => {
    setCustomCircuits((prev) => prev.map((c, x) => (x === ci ? { ...c, exercises: c.exercises.filter((_, y) => y !== i) } : c)));
  };

  /**
   * Drag & drop in the left list. Exercises move in display order (blocks A, B, C…); the moved exercise leaves its
   * superset unless it's dropped between two exercises of the same superset, which it then joins. The arrays are
   * rewritten in display order so the saved order matches what the coach sees. Circuits reorder among themselves.
   */
  const [drag, setDrag] = useState<{ kind: "ex" | "circuit"; idx: number } | null>(null);
  const [dropAt, setDropAt] = useState<{ kind: "ex" | "circuit"; pos: number; at?: number } | null>(null);
  /** Dragging a circuit over an exercise row of block `gi`: it goes before or after that block. */
  const circuitOverExercise = (gi: number) => ({
    onDragOver: (e: React.DragEvent) => {
      if (drag?.kind !== "circuit") return;
      e.preventDefault();
      e.stopPropagation();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const at = e.clientY < r.top + r.height / 2 ? gi : gi + 1;
      const G = groups.length;
      const pos = customCircuits.filter((c) => circuitAt(c, G) <= at).length;
      if (dropAt?.kind !== "circuit" || dropAt.at !== at || dropAt.pos !== pos) setDropAt({ kind: "circuit", pos, at });
    },
    onDrop: (e: React.DragEvent) => {
      if (drag?.kind !== "circuit") return;
      e.preventDefault();
      e.stopPropagation();
      if (dropAt?.kind === "circuit" && dropAt.at !== undefined) moveCircuit(drag.idx, dropAt.pos, dropAt.at);
      setDrag(null);
      setDropAt(null);
    },
  });
  const moveExercise = (from: number, toPos: number) => {
    const display = groups.flat();
    const fromPos = display.indexOf(from);
    if (fromPos < 0) return;
    const gid = new Map<number, number>();
    groups.forEach((g, gi) => g.forEach((i) => gid.set(i, gi)));
    const order = display.filter((i) => i !== from);
    const insertAt = toPos > fromPos ? toPos - 1 : toPos;
    if (insertAt === fromPos) return;
    order.splice(insertAt, 0, from);
    const before = order[insertAt - 1];
    const after = order[insertAt + 1];
    const joins = before !== undefined && after !== undefined && gid.get(before) === gid.get(after);
    gid.set(from, joins ? gid.get(before)! : -1);
    const nextGroups: number[][] = [];
    order.forEach((oldIdx, newIdx) => {
      const last = nextGroups[nextGroups.length - 1];
      const prevOld = order[newIdx - 1];
      if (last && prevOld !== undefined && gid.get(oldIdx) !== -1 && gid.get(oldIdx) === gid.get(prevOld)) last.push(newIdx);
      else nextGroups.push([newIdx]);
    });
    const permute = <T,>(arr: T[]) => order.map((i) => arr[i]!);
    setExercises(permute);
    setExStates(permute);
    setUnits(permute);
    setExtras(permute);
    setGroups(nextGroups);
    setActiveExercise((a) => Math.max(0, order.indexOf(a)));
  };
  /** Circuits move anywhere: `at` is the block they now follow, `toPos` their place among circuits. */
  const moveCircuit = (from: number, toPos: number, at: number) => {
    const insertAt = toPos > from ? toPos - 1 : toPos;
    setCustomCircuits((prev) => {
      const next = [...prev];
      const [c] = next.splice(from, 1);
      next.splice(insertAt, 0, { ...c!, at });
      // Keep the list in session order so C1, C2… read top to bottom.
      const G = groups.length;
      return next.map((x, i) => ({ x, i })).sort((a, b) => circuitAt(a.x, G) - circuitAt(b.x, G) || a.i - b.i).map(({ x }) => x.at === undefined ? { ...x, at: G } : x);
    });
  };
  const dragProps = (kind: "ex" | "circuit", idx: number, pos: number) =>
    ({
          draggable: true,
          onDragStart: (e: React.DragEvent) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", `${kind}:${idx}`);
            setDrag({ kind, idx });
          },
          onDragOver: (e: React.DragEvent) => {
            if (!drag || drag.kind !== kind) return;
            e.preventDefault();
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const p = e.clientY < r.top + r.height / 2 ? pos : pos + 1;
            // A circuit dropped next to another circuit takes that circuit's place in the session.
            const at = kind === "circuit" ? circuitAt(customCircuits[pos]!, groups.length) : undefined;
            if (dropAt?.kind !== kind || dropAt.pos !== p || dropAt.at !== at) setDropAt(at === undefined ? { kind, pos: p } : { kind, pos: p, at });
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            if (drag && dropAt && drag.kind === kind) {
              if (kind === "ex") moveExercise(drag.idx, dropAt.pos);
              else moveCircuit(drag.idx, dropAt.pos, dropAt.at ?? groups.length);
            }
            setDrag(null);
            setDropAt(null);
          },
          onDragEnd: () => {
            setDrag(null);
            setDropAt(null);
          },
        });
  /** Exercise rows take exercises (reorder) and circuits (placed before / after the block). */
  const rowDrag = (exIdx: number, displayPos: number, gi: number) => {
    const ex = dragProps("ex", exIdx, displayPos);
    const circ = circuitOverExercise(gi);
    return {
      ...ex,
      onDragOver: (e: React.DragEvent) => (drag?.kind === "circuit" ? circ.onDragOver(e) : ex.onDragOver(e)),
      onDrop: (e: React.DragEvent) => (drag?.kind === "circuit" ? circ.onDrop(e) : ex.onDrop(e)),
    };
  };
  const dropLine = (kind: "ex" | "circuit", pos: number, edge: "top" | "bottom") =>
    dropAt?.kind === kind && dropAt.pos === (edge === "top" ? pos : pos + 1) ? (
      <span className="pointer-events-none absolute left-1 right-1 h-[2px] rounded-full bg-[#0272B7]" style={{ [edge]: -3 }} />
    ) : null;

  const inputStyle: React.CSSProperties = { backgroundColor: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 6, height: 34, width: "100%", textAlign: "center", fontSize: 14, color: "#0F172A" };

  /**
   * Typing the first serie fills the ones below that are still empty or still had the first one's value (4 × 6: type
   * 6 once). A serie the coach changed by hand keeps its own value.
   */
  const updateSerie = (exIdx: number, i: number, key: "weight" | "reps", value: string) =>
    setExStates((prev) => prev.map((e, ei) => {
      if (ei !== exIdx) return e;
      const old = e.series[0]?.[key] ?? "";
      return {
        ...e,
        series: e.series.map((s, si) => (si === i || (i === 0 && si > 0 && (s[key] === "" || s[key] === old)) ? { ...s, [key]: value } : s)),
      };
    }));
  /** A new serie starts as a copy of the last one. */
  const addSerie = (exIdx: number) => setExStates((prev) => prev.map((e, ei) => {
    if (ei !== exIdx) return e;
    const last = e.series[e.series.length - 1];
    return { ...e, series: [...e.series, { weight: last?.weight ?? "", reps: last?.reps ?? "" }] };
  }));
  const removeSerie = (exIdx: number, i: number) => setExStates((prev) => prev.map((e, ei) => (ei === exIdx ? { ...e, series: e.series.filter((_, si) => si !== i) } : e)));
  const setExField = <K extends keyof ExState>(exIdx: number, key: K, value: ExState[K]) => setExStates((prev) => prev.map((e, ei) => (ei === exIdx ? { ...e, [key]: value } : e)));
  const renameExercise = (exIdx: number, name: string) => setExercises((prev) => prev.map((e, i) => (i === exIdx ? { ...e, name: name.trim() || e.name } : e)));

  const selectExercise = (i: number) => { setActiveExercise(i); sectionRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  const renderMenu = (
    key: string,
    options: { value: string; label: string }[],
    current: string,
    onSelect: (v: string) => void,
    trigger: React.ReactNode,
    align: "center" | "right" = "center",
    fixed = false,
  ) => {
    const open = openMenu === key;
    const panelStyle: React.CSSProperties = { minWidth: 170, backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, boxShadow: "0 4px 12px rgba(0,0,0,0.1)", padding: "4px 0" };
    return (
      <span className="relative inline-flex" style={{ overflow: "visible" }}>
        <button
          type="button"
          onClick={(e) => {
            if (open) { setOpenMenu(null); return; }
            if (fixed) { const r = e.currentTarget.getBoundingClientRect(); setMenuPos({ top: r.bottom + 4, right: window.innerWidth - r.right }); }
            else setMenuPos(null);
            setOpenMenu(key);
          }}
          className="inline-flex cursor-pointer items-center gap-1"
        >
          {trigger}
        </button>
        {open && (
          <div
            className={fixed ? "z-50" : "absolute z-30"}
            style={fixed && menuPos ? { position: "fixed", top: menuPos.top, right: menuPos.right, ...panelStyle } : { top: "100%", ...(align === "center" ? { left: "50%", transform: "translateX(-50%)" } : { right: 0 }), marginTop: 4, ...panelStyle }}
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => { onSelect(opt.value); setOpenMenu(null); }}
                className="flex w-full items-center justify-between gap-3 whitespace-nowrap text-[12px] normal-case hover:bg-[#F8FAFC]"
                style={{ padding: "7px 14px", color: "#0F172A", fontWeight: 400 }}
              >
                {opt.label}
                {opt.value === current && <Check size={12} color="#111827" />}
              </button>
            ))}
          </div>
        )}
      </span>
    );
  };

  const unitTrigger = (label: string) => (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase" style={{ color: "#94A3B8" }}>
      {label}
      <ChevronDown size={10} color="#94A3B8" />
    </span>
  );

  const renderUnitHeader = (exIdx: number, col: "reps" | "weight") => {
    const options = (col === "reps" ? repsUnitOptions : weightUnitOptions).map((o) => ({ value: o, label: o }));
    const current = units[exIdx]![col];
    return (
      <span className="flex flex-1 justify-center">
        {renderMenu(`${exIdx}-${col}`, options, current, (v) => setUnits((prev) => prev.map((u, ui) => (ui === exIdx ? { ...u, [col]: v } : u))), unitTrigger(current))}
      </span>
    );
  };

  const addExtra = (exIdx: number, name: string) => setExtras((prev) => prev.map((list, li) => (li === exIdx ? [...list, { name, values: exStates[exIdx]!.series.map(() => "") }] : list)));
  const updateExtraName = (exIdx: number, varIdx: number, name: string) => setExtras((prev) => prev.map((list, li) => (li === exIdx ? list.map((v, vi) => (vi === varIdx ? { ...v, name } : v)) : list)));
  const updateExtraValue = (exIdx: number, varIdx: number, row: number, value: string) =>
    setExtras((prev) => prev.map((list, li) => (li === exIdx ? list.map((v, vi) => (vi === varIdx ? { ...v, values: v.values.map((x, xi) => (xi === row ? value : x)) } : v)) : list)));
  const removeExtra = (exIdx: number, varIdx: number) => setExtras((prev) => prev.map((list, li) => (li === exIdx ? list.filter((_, vi) => vi !== varIdx) : list)));

  const renderExerciseContent = (exIdx: number, blockLabel: string, chained: boolean, lastOfGroup: boolean) => {
    const ex = exercises[exIdx]!;
    const st = exStates[exIdx]!;
    const u = units[exIdx]!;
    const exExtras = extras[exIdx]!;
    return (
      <>
        <div className="group flex items-center justify-between" style={{ marginBottom: 12 }}>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-bold" style={{ color: chained ? "#6366F1" : "#94A3B8" }}>{blockLabel}</span>
            <h2
              className="text-[17px] font-bold outline-none"
              style={{ color: "#0F172A" }}
              contentEditable
              suppressContentEditableWarning
              spellCheck={false}
              onBlur={(e) => renameExercise(exIdx, e.currentTarget.textContent ?? ex.name)}
            >
              {ex.name}
            </h2>
            <Pencil size={14} color="#94A3B8" className="opacity-0 transition-opacity group-hover:opacity-100" />
          </div>
          <button type="button" aria-label={`Eliminar ${ex.name}`} onClick={() => removeExercise(exIdx)} className="cursor-pointer text-[#CBD5E1] transition-colors hover:text-[#EF4444]">
            <Trash2 size={15} />
          </button>
        </div>

        <div className="flex" style={{ gap: 14, marginBottom: 14 }}>
          <ExerciseVideoThumb name={ex.name} videoUrl={videoByName.get(ex.name.trim().toLowerCase())} onPlay={setVideoModal} />
          <div className="min-w-0 flex-1">
            <label htmlFor={`indicaciones-${exIdx}`} className="block text-[12px] font-medium" style={{ color: "#64748B", marginBottom: 4 }}>Indicaciones</label>
            <textarea
              id={`indicaciones-${exIdx}`}
              value={st.notes}
              onChange={(e) => setExField(exIdx, "notes", e.target.value)}
              placeholder="Agregá indicaciones o consejos para esta ejercicio..."
              className="w-full resize-none text-[13px] outline-none"
              style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: "8px 10px", color: "#0F172A", minHeight: 56 }}
            />
          </div>
        </div>

        <div className="overflow-visible" style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, marginBottom: 12 }}>
          <div className="relative flex items-center text-[11px] font-semibold uppercase" style={{ backgroundColor: "#F8FAFC", borderBottom: "1px solid #E2E8F0", padding: "7px 12px", gap: 12, color: "#94A3B8" }}>
            <span style={{ width: 40 }}>Serie</span>
            {renderUnitHeader(exIdx, "reps")}
            {renderUnitHeader(exIdx, "weight")}
            {exExtras.map((v, vi) => (
              <span key={vi} className="flex flex-1 items-center justify-center gap-1">
                {renderMenu(`${exIdx}-extra-${vi}`, extraVarOptions, v.name, (val) => updateExtraName(exIdx, vi, val), unitTrigger(v.name))}
                <button type="button" aria-label={`Quitar columna ${v.name}`} onClick={() => removeExtra(exIdx, vi)} className="text-[#94A3B8] transition-colors hover:text-[#EF4444]"><X size={10} /></button>
              </span>
            ))}
            <span className="group/add relative flex justify-center" style={{ width: 20 }}>
              {renderMenu(`${exIdx}-addvar`, extraVarOptions, "", (val) => addExtra(exIdx, val), <span title="Agregar variable" aria-label="Agregar variable"><Plus size={11} color="#94A3B8" /></span>, "right")}
            </span>
            <span className="flex-1 text-center">Descanso</span>
            <span style={{ width: 32 }} />
          </div>

          {st.series.map((s, i) => (
            <div key={i} className="flex items-center" style={{ padding: "7px 12px", borderBottom: "1px solid #F8FAFC", gap: 12 }}>
              <span style={{ width: 40 }}>
                <span className="flex items-center justify-center rounded-full text-[12px] font-semibold" style={{ width: 22, height: 22, backgroundColor: "#F1F5F9", color: "#64748B" }}>{i + 1}</span>
              </span>
              <span className="flex-1"><NumInput allowMax aria-label={`${u.reps} serie ${i + 1}`} placeholder={u.reps} value={s.reps} onChange={(v) => updateSerie(exIdx, i, "reps", v)} style={inputStyle} /></span>
              <span className="flex-1">
                {u.weight === "Ninguna" ? (
                  <span style={{ display: "block", height: 34, textAlign: "center", lineHeight: "34px", color: "#CBD5E1", fontSize: 13 }}>—</span>
                ) : (
                  <NumInput aria-label={`${u.weight} serie ${i + 1}`} placeholder={u.weight} value={s.weight} onChange={(v) => updateSerie(exIdx, i, "weight", v)} style={inputStyle} />
                )}
              </span>
              {exExtras.map((v, vi) => (
                <span key={vi} className="flex-1">
                  <input aria-label={`${v.name} serie ${i + 1}`} placeholder={v.name} value={v.values[i] ?? ""} onChange={(e) => updateExtraValue(exIdx, vi, i, e.target.value)} className="outline-none" style={inputStyle} />
                </span>
              ))}
              <span style={{ width: 20 }} />
              <span className="flex flex-1 justify-center">
                <span className="rounded-full text-[11px]" style={{ backgroundColor: "#F1F5F9", color: "#64748B", padding: "3px 8px" }}>{st.rest}</span>
              </span>
              <span className="flex justify-center" style={{ width: 32 }}>
                <button type="button" aria-label={`Eliminar serie ${i + 1}`} className="text-[#CBD5E1] transition-colors hover:text-[#EF4444]" onClick={() => removeSerie(exIdx, i)}><X size={14} /></button>
              </span>
            </div>
          ))}

          <div style={{ padding: "7px 12px", borderTop: "1px solid #F1F5F9" }}>
            <button type="button" onClick={() => addSerie(exIdx)} className="inline-flex items-center gap-1.5 text-[13px] text-[#64748B] transition-colors hover:text-[#111827]"><Plus size={13} />Agregar serie</button>
          </div>
        </div>

        {lastOfGroup && (() => {
          const presets = restOptions.slice(0, -1);
          const isCustom = !presets.includes(st.rest);
          return (
            <div className="flex items-center" style={{ gap: 10 }}>
              <span className="text-[12px]" style={{ color: "#64748B" }}>Descanso entre series</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {presets.map((opt) => {
                  const selected = opt === st.rest;
                  return (
                    <button key={opt} type="button" onClick={() => setExField(exIdx, "rest", opt)} className="rounded-full text-[11px]" style={{ padding: "3px 8px", backgroundColor: selected ? "#111827" : "#F1F5F9", color: selected ? "#FFFFFF" : "#64748B" }}>
                      {opt}
                    </button>
                  );
                })}
                {isCustom ? (
                  <input
                    autoFocus={st.rest === "Custom"}
                    value={st.rest === "Custom" ? "" : st.rest}
                    onChange={(e) => setExField(exIdx, "rest", e.target.value)}
                    placeholder="ej. 75s"
                    aria-label="Descanso personalizado"
                    style={{ width: 64, height: 22, borderRadius: 11, border: "1px solid #111827", fontSize: 11, textAlign: "center", color: "#111827", outline: "none" }}
                  />
                ) : (
                  <button type="button" onClick={() => setExField(exIdx, "rest", "Custom")} className="rounded-full text-[11px]" style={{ padding: "3px 8px", backgroundColor: "#F1F5F9", color: "#64748B" }}>
                    Custom
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </>
    );
  };

  const buildLoadedExercises = (): LoadedExercise[] => {
    const chain = chainFromGroups(groups, exercises.length);
    return exercises.map((e, i) => ({
      id: e.id,
      name: e.name,
      chain: chain[i]!,
      series: exStates[i]!.series,
      notes: exStates[i]!.notes,
      rest: exStates[i]!.rest,
      microRest: exStates[i]!.microRest,
      repsUnit: units[i]!.reps,
      weightUnit: units[i]!.weight,
      extras: extras[i]!,
    }));
  };

  const toCalEx = (e: LoadedExercise) => {
    const first = e.series[0];
    return {
      id: e.id, name: e.name, chain: e.chain,
      sets: String(e.series.length), reps: first?.reps ?? "", weight: first?.weight ?? "",
      series: e.series, notes: e.notes, rest: e.rest, microRest: e.microRest,
      repsUnit: e.repsUnit, weightUnit: e.weightUnit, extras: e.extras,
    };
  };

  // Unsaved-changes check for jumping to another day: compare against what was loaded.
  const snapshot = () => JSON.stringify({ n: sessionName, e: buildLoadedExercises(), c: customCircuits });
  const baseline = useRef<string | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = snapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  /** Opens that day's session (the first strength one) or a new session for that date. */
  const goToDay = (dateKey: string) => {
    if (demo || dateKey === realDate) return;
    const owner = mode === "team" ? { teamId: search.teamId! } : { athleteId: search.athleteId! };
    const daySessions = weekSessions[dateKey] ?? [];
    const target = daySessions.find((x) => !x.field);
    if (!target && daySessions.length > 0) {
      toast.info("Ese día tiene una sesión de campo: se edita desde el calendario.");
      return;
    }
    if (baseline.current !== null && snapshot() !== baseline.current && !window.confirm("Tenés cambios sin guardar en esta sesión. ¿Querés salir igual?")) return;
    if (target) navigate({ to: "/sesiones/$sessionId", params: { sessionId: target.id }, search: owner });
    else navigate({ to: "/sesiones/$sessionId", params: { sessionId: "nueva" }, search: { ...owner, date: dateKey } });
  };

  // Only Lab sessions need a (unique) name; calendar sessions can go without one.
  const templateNameTaken = mode === "lab" && isNameTaken(sessionName, otherTemplateNames);
  const templateNameMissing = mode === "lab" && !sessionName.trim();

  // Team sessions always ask "who is it for?" before saving (null = the whole team).
  const [askRecipients, setAskRecipients] = useState(false);
  const save = async (recipientsOverride?: string[] | null) => {
    if (templateNameTaken || templateNameMissing) return;
    if (demo || !coachId) return;
    setSaving(true);
    try {
      const loaded = buildLoadedExercises();
      if (mode === "lab") {
        const exs: Ex[] = loaded.map((e, i) => ({
          id: e.id, group: abFromGroups(groups, loaded.length)[i]!, name: e.name,
          sets: String(e.series.length), reps: e.series[0]?.reps ?? "", weight: e.series[0]?.weight ?? "",
          series: e.series, notes: e.notes, rest: e.rest, microRest: e.microRest, repsUnit: e.repsUnit, weightUnit: e.weightUnit, extras: e.extras,
        }));
        const payload = { name: sessionName, category, minutes: estimatedMinutes, exercises: exs, circuits: customCircuits };
        if (recordId) await updateSessionTemplate({ id: recordId, ...payload });
        else { const id = await createSessionTemplate(coachId, payload); setRecordId(id); }
        toast.success("Plantilla guardada ✓");
        navigate({ to: "/lab" });
      } else if (mode === "team") {
        const items = loaded.map(toCalEx);
        // Who gets it: everyone on the team, or the players the PF picked.
        const { data: members } = await supabase.from("team_members").select("athlete_id").eq("team_id", search.teamId!);
        const allIds = (members ?? []).map((m) => m.athlete_id as string);
        const chosen = recipientsOverride !== undefined ? recipientsOverride : recipientIds;
        const targetIds = chosen ? allIds.filter((id) => chosen.includes(id)) : allIds;
        if (recordId) {
          await patchTeamSessionGroup(recordId, { name: sessionName, status, minutes: estimatedMinutes, items, circuits: customCircuits });
          await setTeamSessionRecipients(coachId, search.teamId!, recordId, targetIds, {
            date: realDate ?? new Date().toISOString().slice(0, 10), name: sessionName, status, minutes: estimatedMinutes, items, circuits: customCircuits,
          });
        } else {
          const group = await addTeamSession(coachId, search.teamId!, targetIds, search.date ?? new Date().toISOString().slice(0, 10), { name: sessionName, minutes: estimatedMinutes, items, circuits: customCircuits });
          setRecordId(group.id);
        }
        toast.success("Sesión guardada ✓");
        navigate({ to: "/equipos", search: { equipo: search.teamId! } });
      } else if (mode === "athlete") {
        const items = loaded.map(toCalEx);
        const payload: DaySession = { id: recordId ?? uid(), name: sessionName, status, minutes: estimatedMinutes, items, circuits: customCircuits };
        if (recordId) await updateAthleteSession(payload);
        else await insertAthleteSession(coachId, search.athleteId!, search.date ?? new Date().toISOString().slice(0, 10), payload);
        toast.success("Sesión guardada ✓");
        navigate({ to: "/atletas/$athleteId", params: { athleteId: search.athleteId! } });
      } else if (mode === "program") {
        const week = Number(search.week ?? 0);
        const day = Number(search.day ?? 0);
        const exs = loaded.map((e, i) => ({
          id: e.id, name: e.name, sets: String(e.series.length), reps: e.series[0]?.reps ?? "", weight: e.series[0]?.weight ?? "",
          chained: chainFromGroups(groups, loaded.length)[i]!, series: e.series, notes: e.notes, rest: e.rest, microRest: e.microRest, repsUnit: e.repsUnit, weightUnit: e.weightUnit, extras: e.extras,
        }));
        await upsertProgramSession(coachId, search.programId!, week, day, Number(search.slot ?? 0), { name: sessionName, exercises: exs, circuits: customCircuits });
        toast.success("Sesión guardada ✓");
        navigate({ to: "/lab" });
      }
    } catch {
      toast.error("No se pudo guardar la sesión");
    } finally {
      setSaving(false);
    }
  };

  const saveAsTemplate = async () => {
    if (demo || !coachId) return;
    setSavingTemplate(true);
    try {
      const loaded = buildLoadedExercises();
      const exs: Ex[] = loaded.map((e, i) => ({
        id: uid(), group: abFromGroups(groups, loaded.length)[i]!, name: e.name,
        sets: String(e.series.length), reps: e.series[0]?.reps ?? "", weight: e.series[0]?.weight ?? "",
        series: e.series, notes: e.notes, rest: e.rest, microRest: e.microRest, repsUnit: e.repsUnit, weightUnit: e.weightUnit, extras: e.extras,
      }));
      await createSessionTemplate(coachId, {
        name: sessionName, category, minutes: estimatedMinutes,
        exercises: exs, circuits: customCircuits.map((c) => ({ ...c })),
      });
      toast.success("Guardado en Lab ✓");
    } catch {
      toast.error("No se pudo guardar en Lab");
    } finally {
      setSavingTemplate(false);
    }
  };

  const bodyHeight = demo ? `${demo.height - 56}px` : "calc(100vh - 56px)";
  const rootClass = demo
    ? "relative overflow-hidden bg-background"
    : "grid h-screen grid-cols-[240px_1fr] overflow-hidden bg-background";
  const rootStyle = demo ? { height: demo.height } : undefined;

  if (loading) {
    return (
      <div className={rootClass} style={rootStyle}>
        {demo ? null : <Sidebar />}
        <main />
      </div>
    );
  }

  return (
    <div className={rootClass} style={rootStyle}>
      {demo ? null : <Sidebar />}

      <div className={`flex min-w-0 flex-col ${demo ? "h-full" : "h-screen"}`}>
        <header className="flex h-14 shrink-0 items-center justify-between bg-surface" style={{ borderBottom: "1px solid #E2E8F0", padding: "0 20px" }}>
          <div className="flex min-w-0 items-center" style={{ gap: 6 }}>
            <button type="button" className="flex items-center" style={{ gap: 6, cursor: demo ? "default" : "pointer", background: "none", border: "none", padding: 0 }} onClick={demo ? undefined : goBack}>
              <ChevronLeft size={16} color="#64748B" />
              <span className="text-[13px]" style={{ color: "#64748B" }}>{mode === "team" ? "Equipos" : mode === "athlete" ? "Atleta" : "Lab"}</span>
            </button>
            <span className="text-[13px]" style={{ color: "#E2E8F0" }}>/</span>
            {headerSub ? (
              <span className="whitespace-nowrap text-[11px] font-medium" style={{ backgroundColor: "#F1F5F9", color: "#374151", padding: "3px 8px", borderRadius: 6 }}>{headerSub}</span>
            ) : null}
            {mode === "team" && teamPlayers.length ? (
              <RecipientButton players={teamPlayers} selected={recipientIds} onClick={() => setRecipientOpen(true)} />
            ) : null}
            {mode === "lab" ? (
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as LabSession["category"])}
                aria-label="Categoría"
                className="whitespace-nowrap text-[11px] font-medium"
                style={{ backgroundColor: "#F1F5F9", color: "#374151", padding: "3px 8px", borderRadius: 6, border: "none" }}
              >
                {["Fuerza", "Cardio", "Movilidad", "Circuito"].map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            ) : null}
            <input
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              aria-label="Nombre de la sesión"
              placeholder={mode === "lab" ? "Nombre de la sesión" : "Sin nombre (opcional)"}
              aria-invalid={templateNameTaken || templateNameMissing}
              className="truncate text-[13px] font-semibold"
              style={{ color: "#0F172A", border: "none", outline: "none", background: "transparent", minWidth: 160 }}
            />
            {templateNameTaken ? (
              <span className="whitespace-nowrap text-[12px] font-medium" style={{ color: "#DC2626" }}>Ese nombre ya está en uso</span>
            ) : templateNameMissing ? (
              <span className="whitespace-nowrap text-[12px] font-medium" style={{ color: "#DC2626" }}>Ponele un nombre para guardarla en el Lab</span>
            ) : null}
            {headerLabel && mode === "program" ? <span className="whitespace-nowrap text-[12px]" style={{ color: "#94A3B8" }}>· {headerLabel}</span> : null}
          </div>

          <div className="flex items-center" style={{ gap: 10 }}>
            {mode !== "lab" && !demo ? (
              <div className="relative">
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DaySession["status"])}
                  aria-label="Estado"
                  className="appearance-none"
                  style={{ border: "1px solid #E2E8F0", borderRadius: 6, height: 30, padding: "0 30px 0 10px", fontSize: 12, color: "#374151", backgroundColor: "#FFFFFF", cursor: "pointer" }}
                >
                  <option value="draft">Borrador</option>
                  <option value="published">Publicada</option>
                  <option value="done">Completada</option>
                </Select>
                {/* Own chevron with breathing room (the native arrow sits flush against the border) */}
                <ChevronDown size={14} color="#64748B" className="pointer-events-none absolute right-[10px] top-1/2 -translate-y-1/2" />
              </div>
            ) : null}
            {mode === "athlete" && !demo ? (
              <button
                type="button"
                disabled={savingTemplate}
                onClick={saveAsTemplate}
                title="Guarda una copia reutilizable en Lab, sin afectar la sesión de este atleta"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold"
                style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", color: "#374151", borderRadius: 6, padding: "6px 16px", opacity: savingTemplate ? 0.6 : 1, cursor: savingTemplate ? "not-allowed" : "pointer" }}
              >
                {savingTemplate ? "Guardando…" : "Guardar en Lab"}
              </button>
            ) : null}
            {demo ? (
              <span className="whitespace-nowrap text-[12px] font-medium" style={{ backgroundColor: "#FEF9C3", color: "#854D0E", padding: "5px 10px", borderRadius: 6 }}>
                Modo prueba · no se guarda nada
              </span>
            ) : (
              <button
                type="button"
                disabled={saving || templateNameTaken || templateNameMissing}
                title={templateNameTaken ? NAME_TAKEN_MSG : templateNameMissing ? "Ponele un nombre para guardarla en el Lab" : undefined}
                onClick={() => (mode === "team" && teamPlayers.length ? setAskRecipients(true) : save())}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white"
                style={{ backgroundColor: "#111827", borderRadius: 6, padding: "6px 16px", opacity: saving ? 0.6 : 1, cursor: saving ? "not-allowed" : "pointer" }}
              >
                <Upload size={14} />
                {saving ? "Guardando…" : "Guardar sesión"}
              </button>
            )}
          </div>
        </header>

        <div className="grid min-h-0" style={{ gridTemplateColumns: "260px 1fr 240px", height: bodyHeight, overflow: "hidden" }}>
          <aside className="flex min-h-0 flex-col bg-surface" style={{ borderRight: "1px solid #E2E8F0" }}>
            <div style={{ padding: 16, borderBottom: "1px solid #E2E8F0" }}>
              <h2 className="text-[13px] font-semibold" style={{ color: "#0F172A" }}>Ejercicios</h2>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" style={{ padding: 8, gap: 4 }}>
              {interleaveCircuits(groups, customCircuits).map((step) => step.kind === "group" ? (() => {
                const { group: indices, gi } = step;
                return <Fragment key={`g-${exercises[indices[0]!]?.id ?? gi}`}>{indices.map((exIdx, posInGroup) => {
                  const displayPos = groups.slice(0, gi).reduce((acc, g) => acc + g.length, 0) + posInGroup;
                  const ex = exercises[exIdx]!;
                  const st = exStates[exIdx];
                  const active = exIdx === activeExercise;
                  const chained = indices.length > 1;
                  return (
                    <div
                      key={ex.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => selectExercise(exIdx)}
                      onKeyDown={(e) => { if (e.key === "Enter") selectExercise(exIdx); }}
                      {...rowDrag(exIdx, displayPos, gi)}
                      className="relative flex cursor-pointer items-center text-left"
                      style={{ gap: 8, padding: "8px 10px", borderRadius: 6, backgroundColor: active ? "#F1F5F9" : "transparent", opacity: drag?.kind === "ex" && drag.idx === exIdx ? 0.4 : 1 }}
                    >
                      {dropLine("ex", displayPos, "top")}
                      {displayPos === exercises.length - 1 ? dropLine("ex", displayPos, "bottom") : null}
                      {posInGroup === 0 && dropAt?.kind === "circuit" && dropAt.at === gi ? <span className="pointer-events-none absolute left-1 right-1 h-[2px] rounded-full bg-[#D97706]" style={{ top: -3 }} /> : null}
                      {posInGroup === indices.length - 1 && dropAt?.kind === "circuit" && dropAt.at === gi + 1 && !customCircuits.some((c) => circuitAt(c, groups.length) === gi + 1) ? <span className="pointer-events-none absolute left-1 right-1 h-[2px] rounded-full bg-[#D97706]" style={{ bottom: -3 }} /> : null}
                      <span className="cursor-grab active:cursor-grabbing" title="Arrastrá para cambiar el orden"><GripVertical size={14} color="#94A3B8" /></span>
                      <span className="font-mono text-[11px] font-bold" style={{ color: chained ? "#6366F1" : "#94A3B8" }}>{blockLabels[exIdx]}</span>
                      <span className="flex-1 truncate text-[13px]" style={{ color: "#0F172A", fontWeight: active ? 600 : 400 }}>{ex.name}</span>
                      <span className="text-[11px]" style={{ color: "#94A3B8" }}>{st ? `${st.series.length} series` : ""}</span>
                      <button type="button" aria-label={`Eliminar ${ex.name}`} onClick={(e) => { e.stopPropagation(); removeExercise(exIdx); }} className="cursor-pointer text-[#CBD5E1] transition-colors hover:text-[#EF4444]"><Trash2 size={15} /></button>
                      <ChevronRight size={14} color={active ? "#111827" : "#CBD5E1"} />
                    </div>
                  );
                })}</Fragment>;
              })() : (() => {
                const { circuit: c, ci: i } = step;
                const timer = circuitTimerLabel(c);
                return (
                  <button
                    key={`nav-${c.name}-${i}`}
                    type="button"
                    onClick={() => circuitRefs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    {...dragProps("circuit", i, i)}
                    className="relative flex cursor-pointer items-center text-left"
                    style={{ gap: 8, padding: "8px 10px", borderRadius: 6, opacity: drag?.kind === "circuit" && drag.idx === i ? 0.4 : 1 }}
                  >
                    {dropLine("circuit", i, "top")}
                    {i === customCircuits.length - 1 ? dropLine("circuit", i, "bottom") : null}
                    <span className="cursor-grab active:cursor-grabbing" title="Arrastrá para cambiar el orden"><GripVertical size={14} color="#94A3B8" /></span>
                    <span className="font-mono text-[11px] font-bold" style={{ color: "#D97706" }}>{circuitLabels[i]}</span>
                    <span className="flex-1 truncate text-[13px]" style={{ color: "#0F172A" }}>{c.name}</span>
                    <span className="text-[11px]" style={{ color: "#94A3B8" }}>{timer || c.type.toUpperCase()}</span>
                  </button>
                );
              })())}
            </div>

            <div className="flex flex-col" style={{ padding: 12, borderTop: "1px solid #E2E8F0", gap: 8 }}>
              {["Agregar ejercicio", "Agregar circuito"].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => (label === "Agregar ejercicio" ? openPickerFor(null) : startAddCircuit())}
                  className="inline-flex w-full items-center justify-center gap-1.5 text-[13px] transition-colors hover:bg-[#F8FAFC]"
                  style={{ border: "1px dashed #CBD5E1", backgroundColor: "transparent", color: "#64748B", borderRadius: 6, padding: 8 }}
                >
                  <Plus size={14} />{label}
                </button>
              ))}
            </div>

            {(mode === "athlete" || mode === "team") && realDate ? (
              <div className="shrink-0" style={{ borderTop: "1px solid #E2E8F0", padding: 12 }}>
                <h2 className="text-[12px] font-semibold" style={{ color: "#0F172A", marginBottom: 10 }}>Semana</h2>
                <div className="grid grid-cols-7" style={{ gap: 4 }}>
                  {weekDates(realDate).map(({ label, dateKey, dayNum }) => {
                    const st = weekStatus[dateKey];
                    const isCurrent = dateKey === realDate;
                    const daySessions = weekSessions[dateKey] ?? [];
                    // Cardio-only days are grey (edited from the calendar); strength days are light blue (clickable).
                    const fieldOnly = daySessions.length > 0 && daySessions.every((x) => x.field);
                    const bg = !st ? "transparent" : fieldOnly ? "#EEF1F5" : st === "done" ? "#0272B7" : "#E6F2FA";
                    const border = !st
                      ? "1px dashed #E2E8F0"
                      : fieldOnly
                        ? "1px solid #D5DBE3"
                        : st === "done"
                          ? "1px solid #0272B7"
                          : `1px ${st === "draft" ? "dashed" : "solid"} #8EC3E6`;
                    const inert = isCurrent || demo || fieldOnly;
                    return (
                      <button
                        key={dateKey}
                        type="button"
                        onClick={() => goToDay(dateKey)}
                        aria-current={isCurrent ? "date" : undefined}
                        title={isCurrent ? "Sesión actual" : fieldOnly ? "Sesión de campo: se edita desde el calendario" : st ? "Abrir la sesión de este día" : "Crear una sesión este día"}
                        aria-label={`${label} ${dayNum}: ${isCurrent ? "sesión actual" : fieldOnly ? "sesión de campo" : st ? "abrir sesión" : "crear sesión"}`}
                        className={`group flex flex-col items-center rounded-[6px] transition-colors ${inert ? "cursor-default" : "hover:bg-[#F1F5F9]"}`}
                        style={{ gap: 4, padding: "2px 0 3px", background: "transparent", border: "none", boxShadow: "none" }}
                      >
                        <span className="text-[9px] font-semibold" style={{ color: isCurrent ? "#0F172A" : "#94A3B8" }}>{label}</span>
                        <span className="text-[11px]" style={{ color: isCurrent ? "#0F172A" : "#64748B", fontWeight: isCurrent ? 700 : 400 }}>{dayNum}</span>
                        <span
                          className="flex items-center justify-center"
                          style={{ width: "100%", height: 20, borderRadius: 5, backgroundColor: bg, border, outline: isCurrent ? "2px solid #111827" : "none", outlineOffset: -1, color: st === "done" ? "#FFFFFF" : "#64748B" }}
                        >
                          {!st && !isCurrent && !demo ? <Plus size={11} className="opacity-0 transition-opacity group-hover:opacity-100" color="#94A3B8" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {mode === "program" ? (
              <div className="shrink-0" style={{ borderTop: "1px solid #E2E8F0", padding: 12 }}>
                <h2 className="text-[12px] font-semibold" style={{ color: "#0F172A", marginBottom: 10 }}>Semanas del programa</h2>
                <div className="grid" style={{ gridTemplateColumns: "24px repeat(7, 1fr)", gap: 3, alignItems: "center" }}>
                  <span />
                  {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
                    <span key={d} className="text-center text-[9px] font-semibold" style={{ color: "#94A3B8" }}>{d}</span>
                  ))}
                  {Array.from({ length: programWeeks }, (_, w) => (
                    <Fragment key={`sem-${w}`}>
                      <span className="text-[10px] font-semibold" style={{ color: "#64748B" }}>S{w + 1}</span>
                      {Array.from({ length: 7 }, (_, d) => {
                        const key = `${w}-${d}`;
                        const has = programDays.has(key);
                        const current = String(search.week ?? 0) === String(w) && String(search.day ?? 0) === String(d);
                        return (
                          <span
                            key={key}
                            style={{ height: 18, borderRadius: 4, backgroundColor: current ? "#111827" : has ? "#F1F5F9" : "transparent", border: current ? "1px solid #111827" : has ? "1px solid #E2E8F0" : "1px dashed #E2E8F0" }}
                          />
                        );
                      })}
                    </Fragment>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="shrink-0" style={{ borderTop: "1px solid #E2E8F0", padding: 12 }}>
              <h2 className="text-[12px] font-semibold" style={{ color: "#0F172A", marginBottom: 8 }}>Resumen</h2>
              <div style={{ fontSize: 12, color: "#64748B", display: "flex", flexDirection: "column", gap: 4 }}>
                <span>{totalExercises} {totalExercises === 1 ? "ejercicio" : "ejercicios"}</span>
                <span>~{estimatedMinutes} min estimados</span>
              </div>
            </div>
          </aside>

          <main className="min-h-0 min-w-0" style={{ backgroundColor: "#F8FAFC", overflowY: "scroll", height: "100%", boxSizing: "border-box", padding: 24 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {interleaveCircuits(groups, customCircuits).map((step) => step.kind === "group" ? (() => {
                const { group: indices, gi } = step;
                const groupActive = indices.includes(activeExercise);
                // Chaining joins this block with the next one; not across a circuit placed between them.
                const canChain = gi < groups.length - 1 && !customCircuits.some((c) => circuitAt(c, groups.length) === gi + 1);
                if (indices.length === 1) {
                  const exIdx = indices[0]!;
                  const ex = exercises[exIdx]!;
                  return (
                    <Fragment key={ex.id}>
                      <section
                        ref={(el) => { sectionRefs.current[exIdx] = el; }}
                        style={{ scrollMarginTop: 8, backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: "10px 14px", boxShadow: groupActive ? "0 0 0 2px #111827 inset" : undefined }}
                      >
                        {renderExerciseContent(exIdx, blockLabels[exIdx]!, false, true)}
                      </section>
                      {canChain && <ChainConnector onClick={() => chainGroups(gi)} />}
                    </Fragment>
                  );
                }
                return (
                  <Fragment key={`chained-${gi}`}>
                    <section style={{ backgroundColor: "#FFFFFF", border: "1px solid #DDD6FE", borderLeft: "3px solid #6366F1", borderRadius: 8, overflow: "hidden", boxShadow: groupActive ? "0 0 0 2px #6366F1 inset" : undefined }}>
                      {indices.map((exIdx, pos) => {
                        const ex = exercises[exIdx]!;
                        const st = exStates[exIdx]!;
                        const last = pos === indices.length - 1;
                        return (
                          <div key={ex.id}>
                            <div ref={(el) => { sectionRefs.current[exIdx] = el; }} style={{ scrollMarginTop: 8, padding: "10px 14px" }}>
                              {renderExerciseContent(exIdx, blockLabels[exIdx]!, true, last)}
                            </div>
                            {!last && (
                              <div style={{ position: "relative", height: 1, backgroundColor: "#EEF2FF" }}>
                                <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)" }}>
                                  <div className="flex items-center gap-2" style={{ backgroundColor: "#FFFFFF", padding: "0 6px" }}>
                                    {st.microRest === null ? (
                                      <button type="button" aria-label="Agregar micro descanso" onClick={() => setExField(exIdx, "microRest", "15s")} className="flex cursor-pointer items-center justify-center"><Plus size={14} color="#6366F1" /></button>
                                    ) : (
                                      <div className="flex items-center gap-1">
                                        {microRestOptions.map((opt) => {
                                          const selected = opt === st.microRest;
                                          return (
                                            <button key={opt} type="button" onClick={() => setExField(exIdx, "microRest", opt)} className="rounded-full text-[10px]" style={{ padding: "2px 7px", backgroundColor: selected ? "#111827" : "#FFFFFF", color: selected ? "#FFFFFF" : "#64748B", border: "1px solid #DDD6FE" }}>{opt}</button>
                                          );
                                        })}
                                        <button type="button" aria-label="Quitar micro descanso" onClick={() => setExField(exIdx, "microRest", null)} className="text-[#CBD5E1] transition-colors hover:text-[#EF4444]"><X size={12} /></button>
                                      </div>
                                    )}
                                    <button type="button" aria-label="Desencadenar ejercicios" onClick={() => unchainGroup(gi)} className="cursor-pointer text-[#CBD5E1] transition-colors hover:text-[#EF4444]"><Unlink size={14} /></button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </section>
                    {canChain && <ChainConnector onClick={() => chainGroups(gi)} />}
                  </Fragment>
                );
              })() : (() => {
                const { circuit: c, ci: i } = step;
                const timer = circuitTimerLabel(c);
                const prefix = c.type === "EMOM" ? "M" : c.type === "TABATA" && c.tabataAlternate ? "S" : "E";
                const colHeadStyle: React.CSSProperties = { fontSize: 10, fontWeight: 600, color: "#D97706", textTransform: "uppercase", letterSpacing: "0.4px", textAlign: "center", width: 64 };
                return (
                  <section
                    key={`${c.name}-${i}`}
                    ref={(el) => { circuitRefs.current[i] = el; }}
                    style={{ backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderLeft: "3px solid #D97706", borderRadius: 14, overflow: "hidden" }}
                  >
                    <div className="flex items-center" style={{ padding: "12px 16px", gap: 8, borderBottom: "1px solid #F1F5F9" }}>
                      <input
                        value={c.name}
                        aria-label={`Nombre del circuito ${i + 1}`}
                        onChange={(e) => renameCircuit(i, e.target.value)}
                        className="circuit-name-input text-[14px] font-semibold"
                        style={{ color: "#111827", background: "transparent", border: "1px solid transparent", borderRadius: 6, padding: "2px 6px", outline: "none", minWidth: 0, width: `${Math.max(8, (c.name || "Circuito").length + 1)}ch` }}
                      />
                      <span className="flex-1 truncate text-[12px]" style={{ color: "#94A3B8", whiteSpace: "nowrap" }}>{c.type.toUpperCase()}{timer ? ` · ${timer}` : ""}</span>
                      {!demo && coachId ? (
                        savedCircuitSigs.has(JSON.stringify(withoutAt(c))) ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-[12px]" style={{ color: "#16A34A" }}>
                            <Check size={13} /> Guardado en Lab
                          </span>
                        ) : isNameTaken(c.name, libraryCircuitNames) ? (
                          <span
                            className="shrink-0 cursor-not-allowed text-[12px]"
                            style={{ color: "#94A3B8" }}
                            title="Ya tenés un circuito guardado con ese nombre. Cambiale el nombre para guardarlo."
                          >
                            Guardar en mis circuitos · nombre en uso
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={savingCircuit === i}
                            onClick={() => saveCircuitToLibrary(i)}
                            title="Queda guardado en Lab → Bloques para reusarlo en otras sesiones"
                            className="shrink-0 cursor-pointer text-[12px] font-medium hover:underline"
                            style={{ color: "#0272B7", background: "none", border: "none", padding: 0 }}
                          >
                            {savingCircuit === i ? "Guardando…" : "Guardar en mis circuitos"}
                          </button>
                        )
                      ) : null}
                      <button type="button" aria-label={`Editar circuito ${c.name}`} onClick={() => { setEditingCircuit(i); setCircuitOpen(true); }} className="cursor-pointer text-[#CBD5E1] transition-colors hover:text-[#111827]"><Settings2 size={16} /></button>
                      <div style={{ position: "relative" }}>
                        <button type="button" aria-label={`Eliminar circuito ${c.name}`} onClick={() => setConfirmDeleteCircuit(i)} className="cursor-pointer text-[#CBD5E1] transition-colors hover:text-[#111827]"><Trash2 size={16} /></button>
                        {confirmDeleteCircuit === i && (
                          <div style={{ position: "absolute", top: 26, right: 0, zIndex: 20, backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10, padding: 12, width: 200, boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
                            <p className="text-[13px] font-medium" style={{ color: "#111827", marginBottom: 10 }}>¿Eliminar circuito?</p>
                            <div className="flex items-center justify-end" style={{ gap: 8 }}>
                              <button type="button" onClick={() => setConfirmDeleteCircuit(null)} className="cursor-pointer text-[12px]" style={{ border: "1px solid #E2E8F0", borderRadius: 8, padding: "5px 12px", color: "#374151", backgroundColor: "#FFFFFF" }}>Cancelar</button>
                              <button type="button" onClick={() => removeCircuit(i)} className="cursor-pointer text-[12px] font-semibold" style={{ border: "none", borderRadius: 8, padding: "5px 12px", color: "#FFFFFF", backgroundColor: "#EF4444" }}>Eliminar</button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center" style={{ backgroundColor: "#FEFCE8", borderBottom: "1px solid #FDE68A", padding: "4px 16px" }}>
                      <span style={{ flex: 1 }} />
                      <span style={colHeadStyle}>Reps</span>
                      <span style={colHeadStyle}>Kg</span>
                      <span style={{ width: 32 }} />
                    </div>

                    <div>
                      {c.exercises.map((ex, xi) => (
                        <div key={`${ex.name}-${xi}`} className="flex items-center" style={{ padding: "10px 16px", borderBottom: "1px solid #F8FAFC" }}>
                          <span className="font-mono text-[11px] font-bold" style={{ color: "#D97706", width: 24 }}>{prefix}{xi + 1}</span>
                          <span className="flex-1 truncate text-[13px] font-medium" style={{ color: "#111827" }}>{ex.name}</span>
                          <span className="text-[13px] text-center" style={{ width: 64, color: "#374151" }}>{ex.reps || "—"}</span>
                          <span className="text-[13px] text-center" style={{ width: 64, color: "#374151" }}>{ex.weight ? `${ex.weight} ${ex.unit}` : "—"}</span>
                          <div style={{ width: 32, display: "flex", justifyContent: "center" }}>
                            <button type="button" aria-label={`Eliminar ${ex.name}`} onClick={() => removeCircuitExercise(i, xi)} className="cursor-pointer text-[#CBD5E1] transition-colors hover:text-[#EF4444]"><Trash2 size={14} /></button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {editingDesc === i ? (
                      <textarea
                        autoFocus
                        value={c.description}
                        onChange={(e) => setCircuitDescription(i, e.target.value)}
                        onBlur={() => setEditingDesc(null)}
                        aria-label={`Descripción del circuito ${c.name}`}
                        placeholder="Instrucciones para el atleta..."
                        className="text-[12px] italic"
                        style={{ width: "100%", minHeight: 60, border: "none", borderTop: "1px solid #F8FAFC", padding: "10px 16px", color: "#94A3B8", outline: "none", resize: "vertical", fontFamily: "inherit", backgroundColor: "#FFFFFF" }}
                      />
                    ) : (
                      <p onClick={() => setEditingDesc(i)} className="text-[12px] italic cursor-text" style={{ color: "#94A3B8", padding: "10px 16px", borderTop: "1px solid #F8FAFC", minHeight: 40 }}>
                        {c.description || "Agregar instrucciones para el atleta..."}
                      </p>
                    )}

                    <div className="flex items-center" style={{ padding: "10px 16px", borderTop: "1px solid #F1F5F9", gap: 8 }}>
                      <button type="button" onClick={() => openPickerFor(`custom-${i}`)} className="inline-flex cursor-pointer items-center text-[12px] transition-colors hover:text-[#111827]" style={{ color: "#94A3B8", gap: 4 }}>
                        <Plus size={12} />Agregar ejercicio
                      </button>
                    </div>
                  </section>
                );
              })())}

              <div className="flex flex-col" style={{ gap: 8 }}>
                {["Agregar ejercicio", "Agregar circuito"].map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => (label === "Agregar ejercicio" ? openPickerFor(null) : startAddCircuit())}
                    className="inline-flex w-full items-center justify-center gap-1.5 text-[13px] transition-colors hover:bg-[#F1F5F9]"
                    style={{ border: "1px dashed #CBD5E1", backgroundColor: "transparent", color: "#64748B", borderRadius: 6, padding: 10 }}
                  >
                    <Plus size={14} />{label}
                  </button>
                ))}
              </div>
            </div>
          </main>

          <aside className="min-h-0 overflow-y-auto bg-surface" style={{ borderLeft: "1px solid #E2E8F0", padding: 16 }}>
            {mode === "athlete" ? (
              <>
                <section>
                  <h2 className="text-[12px] font-semibold" style={{ color: "#0F172A", marginBottom: 10 }}>Historial en este ejercicio</h2>
                  {!history || (!history.last && !history.pr) ? (
                    <p style={{ fontSize: 12, color: "#94A3B8" }}>Todavía no hay sesiones anteriores con este ejercicio para este atleta.</p>
                  ) : (
                    <>
                      {history.last ? (
                        <div className="flex items-center justify-between" style={{ padding: "6px 0", borderBottom: "1px solid #F8FAFC" }}>
                          <span className="text-[12px]" style={{ color: "#64748B" }}>Últ. sesión</span>
                          <span className="flex items-center gap-1.5">
                            <span className="text-[12px] font-semibold" style={{ color: "#0F172A" }}>{history.last.weight || "—"}kg × {history.last.reps}</span>
                            <span className="text-[11px]" style={{ color: "#94A3B8" }}>{relativeDay(history.last.date)}</span>
                          </span>
                        </div>
                      ) : null}
                      {history.pr ? (
                        <div className="flex items-center justify-between" style={{ padding: "6px 0", borderBottom: "1px solid #F8FAFC" }}>
                          <span className="text-[12px]" style={{ color: "#64748B" }}>Récord (PR)</span>
                          <span className="flex items-center gap-1.5">
                            <span className="text-[12px] font-semibold" style={{ color: "#0F172A" }}>{history.pr.weight}kg × {history.pr.reps}</span>
                            <Trophy size={12} color="#D97706" />
                          </span>
                        </div>
                      ) : null}
                    </>
                  )}
                </section>

                {history?.last && suggestNextLoad(history.last) ? (
                  <section style={{ marginTop: 20 }}>
                    <h2 className="text-[12px] font-semibold" style={{ color: "#0F172A", marginBottom: 8 }}>Próxima carga sugerida</h2>
                    <div className="text-[12px]" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, padding: "10px 12px", color: "#374151", lineHeight: 1.5 }}>
                      {suggestNextLoad(history.last)}
                    </div>
                  </section>
                ) : null}
              </>
            ) : null}

            {exercises[activeExercise] ? (
              <section style={{ marginTop: mode === "athlete" ? 20 : 0 }}>
                <h2 className="text-[12px] font-semibold" style={{ color: "#0F172A", marginBottom: 8 }}>¿No tiene el equipo?</h2>
                {activeExerciseAlternatives.length === 0 ? (
                  <p style={{ fontSize: 12, color: "#94A3B8" }}>
                    {libraryByName.has(exercises[activeExercise]!.name.trim().toLowerCase())
                      ? "No hay otro ejercicio del mismo patrón con otro equipamiento en tu biblioteca todavía."
                      : "Este ejercicio no está en tu biblioteca, así que no puedo sugerir alternativas por patrón de movimiento."}
                  </p>
                ) : (
                  <div className="flex flex-col" style={{ gap: 6 }}>
                    {activeExerciseAlternatives.map((alt) => (
                      <button
                        key={alt.name}
                        type="button"
                        onClick={() => renameExercise(activeExercise, alt.name)}
                        className="flex items-center justify-between text-left transition-colors hover:bg-[#F8FAFC]"
                        style={{ border: "1px solid #E2E8F0", borderRadius: 8, padding: "8px 10px", background: "none", cursor: "pointer" }}
                      >
                        <span style={{ fontSize: 12, color: "#111827" }}>{alt.name}</span>
                        <span style={{ fontSize: 11, color: "#94A3B8" }}>{alt.equipment}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            ) : null}
          </aside>
        </div>
      </div>

      {videoModal ? (
        <div role="presentation" onClick={() => setVideoModal(null)} className="fixed inset-0 flex items-center justify-center" style={{ backgroundColor: "rgba(0,0,0,0.75)", zIndex: 80 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "min(860px, 92vw)", aspectRatio: "16 / 9", position: "relative" }}>
            <button
              type="button"
              aria-label="Cerrar video"
              onClick={() => setVideoModal(null)}
              style={{ position: "absolute", top: -36, right: 0, background: "none", border: "none", cursor: "pointer", color: "#FFFFFF" }}
            >
              <X size={22} />
            </button>
            {isUploadedVideo(videoModal) ? (
              <video src={videoModal} controls autoPlay playsInline style={{ width: "100%", height: "100%", borderRadius: 10, background: "#000" }} />
            ) : (
              <iframe
                src={videoModal}
                title="Video del ejercicio"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                style={{ width: "100%", height: "100%", border: "none", borderRadius: 10 }}
              />
            )}
          </div>
        </div>
      ) : null}

      <ExercisePickerPanel
        open={pickerOpen}
        onClose={() => { setPickerOpen(false); setActiveBlockId(null); }}
        onAdd={addExerciseFromLibrary}
        demoLibrary={demo?.library}
      />
      {askRecipients ? (
        <RecipientPicker
          players={teamPlayers}
          selected={recipientIds}
          confirmLabel={(n) => (n === teamPlayers.length ? "Guardar para todo el equipo" : `Guardar para ${n} ${n === 1 ? "jugador" : "jugadores"}`)}
          onClose={() => setAskRecipients(false)}
          onApply={(ids) => {
            setRecipientIds(ids);
            setAskRecipients(false);
            void save(ids);
          }}
        />
      ) : null}
      {recipientOpen ? (
        <RecipientPicker
          players={teamPlayers}
          selected={recipientIds}
          onClose={() => setRecipientOpen(false)}
          onApply={(ids) => {
            setRecipientIds(ids);
            setRecipientOpen(false);
          }}
        />
      ) : null}
      {circuitPickerOpen && coachId ? (
        <CircuitPickerModal
          coachId={coachId}
          onClose={() => setCircuitPickerOpen(false)}
          onPick={addExistingCircuit}
          onCreateNew={() => {
            setCircuitPickerOpen(false);
            setEditingCircuit(null);
            setCircuitOpen(true);
          }}
        />
      ) : null}
      <CircuitModal
        demoLibrary={demo?.library}
        takenNames={customCircuits.map((c) => c.name)}
        open={circuitOpen}
        mode={editingCircuit === null ? "create" : "edit"}
        initial={editingCircuit === null ? null : (customCircuits[editingCircuit] ?? emptyCircuitConfig())}
        onClose={() => { setCircuitOpen(false); setEditingCircuit(null); }}
        onSubmit={submitCircuit}
      />
    </div>
  );
}
