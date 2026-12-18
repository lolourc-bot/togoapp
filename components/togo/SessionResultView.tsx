import { useEffect, useState } from "react";
import { interleaveCircuits } from "@/lib/circuit-order";
import { CheckCircle2, ChevronLeft, MessageSquare, Pencil } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import type { DaySession } from "@/components/togo/AthleteSessionCard";
import { circuitItemId, fetchItemComments, sessionMediaUrls, type ItemComment } from "@/lib/session-media";

/** Item id under which the athlete's log for interval block `i` of a field session is saved (one row per rep). */
export const fieldIntervalItemId = (i: number) => `field-iv-${i}`;

type SetLog = { item_id: string; set_index: number; reps: string; weight: string; done: boolean; note: string };
type Completion = { rpe: number | null; duration_seconds: number | null };

const card: React.CSSProperties = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 16 };
const cardTitle: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 10 };
const STATUS: Record<DaySession["status"], { text: string; color: string; bg: string }> = {
  draft: { text: "Borrador", color: "#6B7280", bg: "#F1F5F9" },
  published: { text: "Publicada", color: "#2563EB", bg: "#EFF6FF" },
  done: { text: "Hecha", color: "#16A34A", bg: "#F0FDF4" },
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: "#F8FAFC", borderRadius: 10, padding: "8px 10px" }}>
      <div style={{ fontSize: 11, color: "#64748B" }}>{label}</div>
      <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", marginTop: 2 }}>{value}</div>
    </div>
  );
}

/** The athlete's comment on an exercise or circuit: text plus their photos and videos, full width. */
function AthleteComment({ comment, urls }: { comment: ItemComment | undefined; urls: Record<string, string> }) {
  if (!comment || (!comment.body.trim() && comment.media.length === 0)) return null;
  return (
    <div style={{ marginTop: 10, background: "#F8FAFC", borderRadius: 10, padding: 10 }}>
      <div className="flex items-center" style={{ gap: 6, fontSize: 11, fontWeight: 600, color: "#64748B", marginBottom: comment.body.trim() ? 4 : 8 }}>
        <MessageSquare size={12} color="#64748B" /> Comentario del atleta
      </div>
      {comment.body.trim() ? <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.5, whiteSpace: "pre-wrap", marginBottom: comment.media.length ? 8 : 0 }}>{comment.body}</p> : null}
      {comment.media.map((m) => {
        const url = urls[m.path];
        if (!url) return <div key={m.path} style={{ height: 120, borderRadius: 10, background: "#E2E8F0", marginTop: 6 }} />;
        return m.kind === "image" ? (
          <a key={m.path} href={url} target="_blank" rel="noreferrer" style={{ display: "block", marginTop: 6 }}>
            <img src={url} alt="Foto del atleta" style={{ width: "100%", borderRadius: 10, display: "block" }} />
          </a>
        ) : (
          <video key={m.path} src={`${url}#t=0.1`} controls playsInline preload="metadata" style={{ width: "100%", borderRadius: 10, marginTop: 6, background: "#0F172A", display: "block" }} />
        );
      })}
    </div>
  );
}

/**
 * What the coach sees first when opening a session that is already published or done: the plan and what the
 * athlete actually logged (sets, interval reps, distance, time, RPE, notes). Editing is one tap away.
 */
export function SessionResultView({
  session,
  athleteName,
  onBack,
  onEdit,
}: {
  session: DaySession & { date: string };
  athleteName: string;
  onBack: () => void;
  /** Omitted for a team member's copy: team sessions are edited for the whole team, not from one athlete. */
  onEdit?: () => void;
}) {
  const [logs, setLogs] = useState<SetLog[]>([]);
  const [completion, setCompletion] = useState<Completion | null>(null);
  const [comments, setComments] = useState<Record<string, ItemComment>>({});
  const [mediaUrls, setMediaUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    Promise.all([
      supabase.from("athlete_session_sets").select("item_id, set_index, reps, weight, done, note").eq("session_id", session.id),
      supabase.from("session_completions").select("rpe, duration_seconds").eq("session_id", session.id).maybeSingle(),
    ]).then(([sets, comp]) => {
      if (!alive) return;
      setLogs((sets.data ?? []) as SetLog[]);
      setCompletion((comp.data as Completion | null) ?? null);
    });
    fetchItemComments(session.id)
      .then(async (c) => {
        if (!alive) return;
        setComments(c);
        const urls = await sessionMediaUrls(session.id, Object.values(c).flatMap((x) => x.media.map((m) => m.path)));
        if (alive) setMediaUrls(urls);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [session.id]);

  const logsFor = (itemId: string) => logs.filter((l) => l.item_id === itemId).sort((a, b) => a.set_index - b.set_index);
  const done = session.status === "done";
  const badge = STATUS[session.status];
  const dateLabel = new Date(`${session.date}T00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  const f = session.field;

  return (
    <div className="flex h-full flex-col" style={{ background: "#F8FAFC" }}>
      <div className="flex shrink-0 items-center" style={{ gap: 10, padding: "calc(env(safe-area-inset-top, 0px) + 12px) 16px 12px", background: "#FFFFFF", borderBottom: "1px solid #E2E8F0" }}>
        <button type="button" aria-label="Volver" onClick={onBack} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}>
          <ChevronLeft size={22} color="#111827" />
        </button>
        <div className="flex flex-1 flex-col" style={{ minWidth: 0 }}>
          <span className="truncate" style={{ fontSize: 16, fontWeight: 600, color: "#111827" }}>{session.name}</span>
          <span className="truncate" style={{ fontSize: 12, color: "#64748B" }}>{athleteName} · {dateLabel}</span>
        </div>
        {onEdit ? <button type="button" onClick={onEdit} className="flex items-center" style={{ gap: 6, height: 36, padding: "0 12px", borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFFFFF", fontSize: 13, fontWeight: 600, color: "#111827", cursor: "pointer" }}>
          <Pencil size={14} color="#111827" /> Editar
        </button> : null}
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto" style={{ padding: 16, gap: 12, paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}>
        <div className="flex items-center" style={{ gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: badge.color, background: badge.bg, borderRadius: 999, padding: "3px 10px" }}>{badge.text}</span>
          {!done ? <span style={{ fontSize: 12, color: "#64748B" }}>Todavía no la hizo.</span> : null}
        </div>

        {done && (completion?.rpe || completion?.duration_seconds || f?.notes) ? (
          <div style={card}>
            <div style={cardTitle}>Cómo le fue</div>
            <div className="flex" style={{ gap: 8 }}>
              {completion?.rpe ? <Stat label="Esfuerzo (RPE)" value={`${completion.rpe}/10`} /> : null}
              {completion?.duration_seconds ? <Stat label="Duración" value={`${Math.round(completion.duration_seconds / 60)} min`} /> : null}
            </div>
            {f?.notes ? <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.5, marginTop: 10, whiteSpace: "pre-wrap" }}>“{f.notes}”</p> : null}
          </div>
        ) : null}

        {f ? (
          <>
            <div style={card}>
              <div style={cardTitle}>Plan</div>
              <div className="flex" style={{ gap: 8 }}>
                {f.distance ? <Stat label="Distancia" value={`${f.distance} ${f.unit}`} /> : null}
                {f.duration ? <Stat label="Duración" value={f.duration} /> : null}
                {f.effort ? <Stat label="Intensidad" value={`${f.effort}${f.rpe ? ` · RPE ${f.rpe}` : ""}`} /> : null}
              </div>
              {f.instructions?.trim() ? <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.5, marginTop: 10, whiteSpace: "pre-wrap" }}>{f.instructions}</p> : null}
            </div>

            {done && (f.realDistance || f.realTime || f.hrAvg || f.hrMax) ? (
              <div style={card}>
                <div style={cardTitle}>Lo que hizo</div>
                <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {f.realDistance ? <Stat label="Distancia" value={`${f.realDistance} ${f.unit}`} /> : null}
                  {f.realTime ? <Stat label="Tiempo" value={f.realTime} /> : null}
                  {f.hrAvg ? <Stat label="Pulso promedio" value={`${f.hrAvg} lpm`} /> : null}
                  {f.hrMax ? <Stat label="Pulso máximo" value={`${f.hrMax} lpm`} /> : null}
                </div>
              </div>
            ) : null}

            {f.intervals?.map((iv, i) => {
              const reps = Math.max(1, parseInt(iv.reps, 10) || 1);
              const ls = logsFor(fieldIntervalItemId(i));
              const doneCount = ls.filter((l) => l.done).length;
              return (
                <div key={i} style={card}>
                  <div className="flex items-center" style={{ ...cardTitle, gap: 8 }}>
                    <span style={{ flex: 1 }}>{iv.reps} × {iv.len}{iv.rest ? ` · pausa ${iv.rest}` : ""}</span>
                    {ls.length ? <span style={{ fontSize: 12, color: "#16A34A" }}>{doneCount}/{reps} hechas</span> : null}
                  </div>
                  {ls.length ? (
                    <div className="flex flex-col" style={{ gap: 6 }}>
                      {Array.from({ length: reps }, (_, r) => {
                        const l = ls.find((x) => x.set_index === r);
                        return (
                          <div key={r} className="flex items-center" style={{ gap: 10, fontSize: 13 }}>
                            <span style={{ width: 70, color: "#64748B" }}>Pasada {r + 1}</span>
                            <span style={{ flex: 1, fontWeight: 600, color: "#111827" }}>{l?.note || "—"}</span>
                            {l?.done ? <CheckCircle2 size={18} color="#16A34A" /> : <span style={{ fontSize: 12, color: "#94A3B8" }}>No la hizo</span>}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <span style={{ fontSize: 12, color: "#64748B" }}>{done ? "No cargó las pasadas." : "Sin cargar todavía."}</span>
                  )}
                </div>
              );
            })}
          </>
        ) : (
          <>
            {interleaveCircuits(runsOf(session.items), session.circuits).flatMap((step) => step.kind === "circuit" ? [renderCircuit(step.circuit, step.ci)] : step.group.map((it) => {
              const ls = logsFor(it.id);
              const unit = it.weightUnit && it.weightUnit !== "Ninguna" ? ` ${it.weightUnit}` : "";
              return (
                <div key={it.id} style={card}>
                  <div className="flex items-baseline" style={{ gap: 8, marginBottom: ls.length ? 8 : 0 }}>
                    <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: "#111827" }}>{it.name}</span>
                    <span style={{ fontSize: 12, color: "#64748B" }}>Plan: {it.sets} × {it.reps}{it.weight ? ` · ${it.weight}${unit}` : ""}</span>
                  </div>
                  {ls.length ? (
                    <div className="flex flex-col" style={{ gap: 5 }}>
                      {ls.map((l) => (
                        <div key={l.set_index} className="flex items-center" style={{ gap: 10, fontSize: 13 }}>
                          <span style={{ width: 56, color: "#64748B" }}>Serie {l.set_index + 1}</span>
                          <span style={{ flex: 1, fontWeight: 600, color: "#111827" }}>
                            {l.reps || "—"}{l.weight ? ` × ${l.weight}${unit}` : ""}
                            {l.note ? <span style={{ fontWeight: 400, color: "#64748B" }}> · {l.note}</span> : null}
                          </span>
                          {l.done ? <CheckCircle2 size={18} color="#16A34A" /> : null}
                        </div>
                      ))}
                    </div>
                  ) : done ? (
                    <span style={{ fontSize: 12, color: "#64748B" }}>No cargó series.</span>
                  ) : null}
                  <AthleteComment comment={comments[it.id]} urls={mediaUrls} />
                </div>
              );
            }))}
          </>
        )}
      </div>
    </div>
  );
  function renderCircuit(c: DaySession["circuits"][number], i: number) {
    return (
              <div key={`c${i}`} style={card}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "#111827", marginBottom: 4 }}>{c.name || c.type}</div>
                <div style={{ fontSize: 12, color: "#64748B", marginBottom: 6 }}>{c.type}</div>
                {c.exercises.map((e, j) => (
                  <div key={j} style={{ fontSize: 13, color: "#374151" }}>{e.name}{e.reps ? ` · ${e.reps}` : ""}</div>
                ))}
                <AthleteComment comment={comments[circuitItemId(i)]} urls={mediaUrls} />
              </div>
    );
  }
}

/** Exercises grouped into blocks (supersets chained together), to place the circuits among them. */
function runsOf<T extends { chain?: boolean }>(items: T[]): T[][] {
  const runs: T[][] = [];
  for (const it of items) {
    if (it.chain && runs.length > 0) runs[runs.length - 1]!.push(it);
    else runs.push([it]);
  }
  return runs;
}
