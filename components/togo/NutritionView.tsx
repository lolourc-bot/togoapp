import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Apple, Trash2 } from "@/components/togo/icons";
import {
  METRICS,
  NOTE_KIND_LABEL,
  addMeasurement,
  addNutritionNote,
  delta,
  deleteMeasurement,
  deleteNutritionNote,
  fetchMeasurements,
  fetchNutritionNotes,
  fmtNum,
  setNutritionNoteActive,
  type Measurement,
  type MetricKey,
  type NoteKind,
  type NutritionNote,
} from "@/lib/nutrition";
import { supabase } from "@/lib/supabase";
import { ageOn } from "@/lib/isak";
import { IsakForm, saveErrorText } from "./IsakForm";
import { IsakReport } from "./IsakReport";

/**
 * A player's nutrition: evolution chart (one metric at a time), the measurements table and the guidelines.
 * `canManage` (nutritionists / club admin) adds the forms; everyone else (coaches, the player) only reads.
 */

const card: React.CSSProperties = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12 };
const input: React.CSSProperties = { height: 34, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 10px", fontSize: 13, color: "#111827", background: "#FFF", outline: "none", width: "100%" };
const BLUE = "#0272B7";
const fmtDay = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)}/${Number(m)}/${y?.slice(2)}`;
};
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Single-series line chart: 2px line, 8px markers, recessive grid, hover tooltip per point. */
export function MetricChart({ points, unit, label }: { points: { date: string; value: number }[]; unit: string; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <p style={{ fontSize: 12, color: "#94A3B8", padding: "24px 0", textAlign: "center" }}>Sin datos de {label.toLowerCase()} todavía.</p>;
  const W = 560;
  const H = 180;
  const pad = { l: 40, r: 16, t: 14, b: 26 };
  const vals = points.map((p) => p.value);
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  min -= span * 0.15;
  max += span * 0.15;
  const x = (i: number) => (points.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + ((max - v) * (H - pad.t - pad.b)) / (max - min);
  const ticks = [0, 0.5, 1].map((f) => min + (max - min) * f);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const fmt = (v: number) => (Math.abs(max - min) < 10 ? v.toFixed(1) : Math.round(v).toString()).replace(".", ",");
  const h = hover != null ? points[hover] : null;
  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Evolución de ${label}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#EEF2F6" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill="#94A3B8">{fmt(t)}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke={BLUE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={p.date + i}>
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 5 : 4} fill={BLUE} stroke="#FFFFFF" strokeWidth={2} />
            {/* Hit target bigger than the mark. */}
            <rect x={x(i) - 14} y={pad.t} width={28} height={H - pad.t - pad.b} fill="transparent" onMouseEnter={() => setHover(i)} />
          </g>
        ))}
        {[0, points.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={points.length === 1 ? "middle" : i === 0 ? "start" : "end"} fontSize={10} fill="#94A3B8">{fmtDay(points[i]!.date)}</text>
        ))}
        {hover != null ? <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#CBD5E1" strokeDasharray="3 3" /> : null}
      </svg>
      {h ? (
        <div
          style={{ position: "absolute", top: 0, left: `${(x(hover!) / W) * 100}%`, transform: "translate(-50%, -100%)", background: "#111827", color: "#FFF", borderRadius: 8, padding: "5px 9px", fontSize: 12, whiteSpace: "nowrap", pointerEvents: "none" }}
        >
          <b>{fmt(h.value)} {unit}</b> · {fmtDay(h.date)}
        </div>
      ) : null}
    </div>
  );
}

export function NutritionView({ athleteId, canManage, viewer = "staff" }: { athleteId: string; canManage: boolean; viewer?: "staff" | "athlete" }) {
  const [measurements, setMeasurements] = useState<Measurement[] | null>(null);
  const [notes, setNotes] = useState<NutritionNote[]>([]);
  const [metric, setMetric] = useState<MetricKey>("weightKg");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({ measuredAt: todayIso() });
  const [noteForm, setNoteForm] = useState<{ kind: NoteKind; title: string; body: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [isakOpen, setIsakOpen] = useState(false);
  const [athlete, setAthlete] = useState<{ name: string; birthdate: string | null } | null>(null);
  useEffect(() => {
    if (!canManage) return;
    supabase.from("athletes").select("*").eq("id", athleteId).maybeSingle().then(({ data }) => {
      const a = data as { full_name?: string; birthdate?: string | null } | null;
      if (a) setAthlete({ name: a.full_name ?? "", birthdate: a.birthdate ?? null });
    });
  }, [athleteId, canManage]);

  const load = () =>
    Promise.all([fetchMeasurements([athleteId]), fetchNutritionNotes([athleteId])]).then(([m, n]) => {
      setMeasurements(m);
      setNotes(n);
    });
  useEffect(() => {
    load();
  }, [athleteId]);

  const available = useMemo(() => METRICS.filter((mt) => (measurements ?? []).some((m) => m[mt.key] != null)), [measurements]);
  useEffect(() => {
    if (available.length && !available.some((a) => a.key === metric)) setMetric(available[0]!.key);
  }, [available, metric]);

  if (!measurements) return <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>;
  const meta = METRICS.find((m) => m.key === metric)!;
  const points = measurements.filter((m) => m[metric] != null).map((m) => ({ date: m.measuredAt, value: m[metric] as number }));
  const last = measurements[measurements.length - 1] ?? null;
  const prev = measurements.length > 1 ? measurements[measurements.length - 2]! : null;
  const activeNotes = notes.filter((n) => n.active);
  const pastNotes = notes.filter((n) => !n.active);
  const num = (v: string | undefined) => (v && v.trim() ? Number(v.replace(",", ".")) : null);

  const saveMeasurement = async () => {
    setSaving(true);
    try {
      await addMeasurement(athleteId, {
        measuredAt: form["measuredAt"] || todayIso(),
        weightKg: num(form["weightKg"]),
        heightCm: num(form["heightCm"]),
        bodyFatPct: num(form["bodyFatPct"]),
        muscleMassKg: num(form["muscleMassKg"]),
        skinfoldSumMm: num(form["skinfoldSumMm"]),
        waistCm: num(form["waistCm"]),
        notes: form["notes"]?.trim() || null,
      });
      toast.success("Medición guardada");
      setForm({ measuredAt: todayIso() });
      setShowForm(false);
      load();
    } catch (e) {
      toast.error(saveErrorText(e));
    } finally {
      setSaving(false);
    }
  };

  const empty = measurements.length === 0 && notes.length === 0;

  const lastIsak = [...measurements].reverse().find((m) => m.protocol === "isak") ?? null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {isakOpen ? (
        <IsakForm
          athleteId={athleteId}
          athleteName={athlete?.name}
          defaultAge={ageOn(athlete?.birthdate, todayIso())}
          previous={lastIsak?.isak ?? null}
          onClose={() => setIsakOpen(false)}
          onSaved={() => {
            setIsakOpen(false);
            load();
          }}
        />
      ) : null}
      {empty && !canManage ? (
        <div style={{ ...card, padding: 24, textAlign: "center" }}>
          <Apple size={22} color="#CBD5E1" style={{ margin: "0 auto 8px" }} />
          <p style={{ fontSize: 13, color: "#94A3B8" }}>{viewer === "athlete" ? "Todavía no tenés mediciones cargadas." : "Sin datos de nutrición todavía."}</p>
        </div>
      ) : null}

      {canManage ? (
        showForm ? (
          <div style={{ ...card, padding: 14, background: "#F8FAFC" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 10 }}>Medición rápida</div>
            <div className="grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              <label style={{ fontSize: 11, color: "#64748B" }}>Fecha<input type="date" style={{ ...input, marginTop: 4 }} value={form["measuredAt"] ?? ""} onChange={(e) => setForm((f) => ({ ...f, measuredAt: e.target.value }))} /></label>
              {METRICS.map((mt) => (
                <label key={mt.key} style={{ fontSize: 11, color: "#64748B" }}>
                  {mt.label} ({mt.unit})
                  <input inputMode="decimal" style={{ ...input, marginTop: 4 }} value={form[mt.key] ?? ""} onChange={(e) => setForm((f) => ({ ...f, [mt.key]: e.target.value.replace(/[^\d.,]/g, "") }))} />
                </label>
              ))}
            </div>
            <label style={{ fontSize: 11, color: "#64748B", display: "block", marginTop: 10 }}>
              Observaciones
              <input style={{ ...input, marginTop: 4 }} value={form["notes"] ?? ""} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Ej. Medición en ayunas, protocolo ISAK" />
            </label>
            <div className="flex" style={{ gap: 8, marginTop: 12, justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setShowForm(false)} style={{ height: 34, padding: "0 14px", borderRadius: 8, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 13, cursor: "pointer" }}>Cancelar</button>
              <button type="button" disabled={saving || !METRICS.some((mt) => form[mt.key]?.trim())} onClick={saveMeasurement} style={{ height: 34, padding: "0 16px", borderRadius: 8, border: 0, background: "#111827", color: "#FFF", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                {saving ? "Guardando…" : "Guardar medición"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex" style={{ gap: 8 }}>
            <button type="button" onClick={() => setIsakOpen(true)} style={{ flex: 1, height: 38, borderRadius: 10, border: 0, background: "#111827", fontSize: 13, fontWeight: 600, color: "#FFF", cursor: "pointer" }}>
              + Medición completa (ISAK)
            </button>
            <button type="button" onClick={() => setShowForm(true)} style={{ flex: 1, height: 38, borderRadius: 10, border: "1px dashed #CBD5E1", background: "#FFF", fontSize: 13, color: "#374151", cursor: "pointer" }}>
              + Medición rápida
            </button>
          </div>
        )
      ) : null}

      {last ? (
        <div className="flex" style={{ ...card, overflow: "hidden" }}>
          {METRICS.filter((mt) => mt.key !== "heightCm" && last[mt.key] != null).slice(0, 4).map((mt, i, arr) => {
            const d = delta(last[mt.key], prev?.[mt.key] ?? null);
            return (
              <div key={mt.key} style={{ flex: "1 1 0", minWidth: 0, padding: "12px 4px", textAlign: "center", borderRight: i < arr.length - 1 ? "1px solid #F1F5F9" : 0 }}>
                <div style={{ fontSize: 16, fontWeight: 800, color: "#111827", whiteSpace: "nowrap" }}>
                  {(() => { const t = fmtNum(last[mt.key], mt.unit); const k = t.lastIndexOf(" "); return k > 0 ? <>{t.slice(0, k)}<span style={{ fontSize: 11, fontWeight: 600, color: "#64748B" }}> {t.slice(k + 1)}</span></> : t; })()}
                </div>
                <div style={{ fontSize: 11, color: "#94A3B8" }}>
                  {mt.label}
                  {d ? <span style={{ color: "#475569" }}> · {d > 0 ? "+" : ""}{String(d).replace(".", ",")}</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <IsakReport key={measurements.filter((m) => m.protocol === "isak").length} measurements={measurements} />

      {measurements.length > 0 ? (
        <div style={{ ...card, padding: 14 }}>
          <div className="flex items-center" style={{ gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginRight: 6 }}>Evolución · {meta.label}</span>
            {available.map((mt) => (
              <button key={mt.key} type="button" onClick={() => setMetric(mt.key)} style={{ height: 26, padding: "0 10px", borderRadius: 13, fontSize: 11.5, cursor: "pointer", border: `1px solid ${metric === mt.key ? BLUE : "#E2E8F0"}`, background: metric === mt.key ? "#E8F3FA" : "#FFF", color: metric === mt.key ? BLUE : "#475569" }}>
                {mt.label}
              </button>
            ))}
          </div>
          <MetricChart points={points} unit={meta.unit} label={meta.label} />
        </div>
      ) : null}

      {measurements.length > 0 ? (
        <div style={{ ...card, overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
            <thead>
              <tr style={{ background: "#F8FAFC", color: "#94A3B8", fontSize: 11 }}>
                <th style={{ textAlign: "left", padding: "8px 12px", fontWeight: 600 }}>Fecha</th>
                {available.map((mt) => (
                  <th key={mt.key} style={{ textAlign: "right", padding: "8px 10px", fontWeight: 600 }}>{mt.label}</th>
                ))}
                {canManage ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {[...measurements].reverse().map((m) => (
                <tr key={m.id} style={{ borderTop: "1px solid #F1F5F9" }} title={m.notes ?? undefined}>
                  <td style={{ padding: "8px 12px", color: "#374151", whiteSpace: "nowrap" }}>
                    {fmtDay(m.measuredAt)}
                    {m.protocol === "isak" ? <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: BLUE, background: "#E8F3FA", borderRadius: 5, padding: "1px 5px" }}>ISAK</span> : null}
                  </td>
                  {available.map((mt) => (
                    <td key={mt.key} style={{ padding: "8px 10px", textAlign: "right", color: "#111827" }}>{fmtNum(m[mt.key], mt.unit)}</td>
                  ))}
                  {canManage ? (
                    <td style={{ padding: "0 8px", textAlign: "right" }}>
                      <button type="button" aria-label="Borrar medición" onClick={() => deleteMeasurement(m.id).then(load).catch(() => toast.error("No se pudo borrar"))}>
                        <Trash2 size={13} color="#CBD5E1" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div>
        <div className="flex items-center" style={{ marginBottom: 8 }}>
          <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: "#111827" }}>Pautas</span>
          {canManage && !noteForm ? (
            <button type="button" onClick={() => setNoteForm({ kind: "pauta", title: "", body: "" })} style={{ fontSize: 12, color: BLUE, fontWeight: 600 }}>+ Agregar</button>
          ) : null}
        </div>
        {noteForm ? (
          <div style={{ ...card, padding: 12, background: "#F8FAFC", marginBottom: 10 }}>
            <div className="flex" style={{ gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
              {(Object.keys(NOTE_KIND_LABEL) as NoteKind[]).map((k) => (
                <button key={k} type="button" onClick={() => setNoteForm((f) => f && { ...f, kind: k })} style={{ height: 28, padding: "0 10px", borderRadius: 14, fontSize: 12, cursor: "pointer", border: `1px solid ${noteForm.kind === k ? BLUE : "#E2E8F0"}`, background: noteForm.kind === k ? "#E8F3FA" : "#FFF", color: noteForm.kind === k ? BLUE : "#475569" }}>
                  {NOTE_KIND_LABEL[k]}
                </button>
              ))}
            </div>
            <input style={{ ...input, marginBottom: 8 }} placeholder="Título (ej. Desayuno pre-partido)" value={noteForm.title} onChange={(e) => setNoteForm((f) => f && { ...f, title: e.target.value })} />
            <textarea style={{ ...input, height: 70, padding: "8px 10px", resize: "none" }} placeholder="Detalle" value={noteForm.body} onChange={(e) => setNoteForm((f) => f && { ...f, body: e.target.value })} />
            <div className="flex" style={{ gap: 8, marginTop: 8, justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setNoteForm(null)} style={{ height: 32, padding: "0 12px", borderRadius: 8, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 12, cursor: "pointer" }}>Cancelar</button>
              <button
                type="button"
                disabled={!noteForm.title.trim()}
                onClick={() =>
                  addNutritionNote(athleteId, { kind: noteForm.kind, title: noteForm.title.trim(), body: noteForm.body.trim() || null })
                    .then(() => {
                      setNoteForm(null);
                      load();
                    })
                    .catch(() => toast.error("No se pudo guardar"))
                }
                style={{ height: 32, padding: "0 14px", borderRadius: 8, border: 0, background: "#111827", color: "#FFF", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                Guardar
              </button>
            </div>
          </div>
        ) : null}
        {activeNotes.length === 0 && !noteForm ? <p style={{ fontSize: 12, color: "#94A3B8" }}>Sin pautas vigentes.</p> : null}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {activeNotes.map((n) => (
            <div key={n.id} style={{ ...card, padding: "10px 12px" }}>
              <div className="flex items-center" style={{ gap: 8 }}>
                <span style={{ fontSize: 10.5, fontWeight: 600, color: "#475569", background: "#F1F5F9", borderRadius: 6, padding: "2px 7px" }}>{NOTE_KIND_LABEL[n.kind]}</span>
                <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "#111827" }}>{n.title}</span>
                {canManage ? (
                  <>
                    <button type="button" onClick={() => setNutritionNoteActive(n.id, false).then(load)} style={{ fontSize: 11, color: "#94A3B8" }}>Archivar</button>
                    <button type="button" aria-label="Borrar pauta" onClick={() => deleteNutritionNote(n.id).then(load)}><Trash2 size={13} color="#CBD5E1" /></button>
                  </>
                ) : null}
              </div>
              {n.body ? <p style={{ fontSize: 12.5, color: "#374151", marginTop: 4, whiteSpace: "pre-wrap" }}>{n.body}</p> : null}
              <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 4 }}>{fmtDay(n.createdAt)}{n.authorName ? ` · ${n.authorName}` : ""}</p>
            </div>
          ))}
        </div>
        {pastNotes.length > 0 ? (
          <details style={{ marginTop: 10 }}>
            <summary style={{ fontSize: 12, color: "#94A3B8", cursor: "pointer" }}>Pautas anteriores ({pastNotes.length})</summary>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
              {pastNotes.map((n) => (
                <div key={n.id} style={{ fontSize: 12, color: "#64748B" }}>
                  {fmtDay(n.createdAt)} · <b>{n.title}</b>
                  {canManage ? <button type="button" onClick={() => setNutritionNoteActive(n.id, true).then(load)} style={{ marginLeft: 8, color: BLUE }}>Reactivar</button> : null}
                </div>
              ))}
            </div>
          </details>
        ) : null}
      </div>
    </div>
  );
}
