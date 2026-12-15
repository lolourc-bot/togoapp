import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CheckCircle2, ChevronLeft } from "@/components/togo/icons";
import { toast } from "sonner";
import type { FieldData } from "@/components/togo/AthleteSessionCard";
import { completeFieldSession, syncExerciseSets } from "@/lib/session-execution";
import { supabase } from "@/lib/supabase";
import { fieldIntervalItemId } from "@/components/togo/SessionResultView";

type Split = { note: string; done: boolean };

/**
 * Field session on the athlete's phone (run, ride, swim…): the coach's plan on top, and below what they actually
 * did — distance, time, heart rate, RPE and notes — to close it. A done session opens with what they logged.
 */
export function FieldSessionRun({ sessionId, coachId, name, field, done }: { sessionId: string; coachId: string; name: string; field: FieldData; done: boolean }) {
  const navigate = useNavigate();
  const [realDistance, setRealDistance] = useState(field.realDistance ?? "");
  const [realTime, setRealTime] = useState(field.realTime ?? "");
  const [hrAvg, setHrAvg] = useState(field.hrAvg ?? "");
  const [hrMax, setHrMax] = useState(field.hrMax ?? "");
  const [notes, setNotes] = useState(field.notes ?? "");
  const [rpe, setRpe] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // Interval sessions (8 × 400 m…): one row per rep where the athlete logs a time, RPE or whatever they measure, and
  // ticks the ones they did. Saved as they go (same per-set log as strength sessions), so the coach sees it.
  const intervals = field.intervals ?? [];
  const [splits, setSplits] = useState<Split[][]>(() =>
    intervals.map((iv) => Array.from({ length: Math.min(50, Math.max(1, parseInt(iv.reps, 10) || 1)) }, () => ({ note: "", done: false }))),
  );
  useEffect(() => {
    if (!intervals.length) return;
    supabase.from("athlete_session_sets").select("item_id, set_index, done, note").eq("session_id", sessionId).like("item_id", "field-iv-%")
      .then(({ data }) => {
        if (!data?.length) return;
        setSplits((prev) => prev.map((rows, i) => rows.map((row, r) => {
          const saved = data.find((d) => d.item_id === fieldIntervalItemId(i) && d.set_index === r);
          return saved ? { note: saved.note ?? "", done: !!saved.done } : row;
        })));
      });
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps
  const updateSplit = (i: number, r: number, patch: Partial<Split>) => {
    setSplits((prev) => {
      const next = prev.map((rows, bi) => (bi === i ? rows.map((row, ri) => (ri === r ? { ...row, ...patch } : row)) : rows));
      syncExerciseSets(coachId, sessionId, fieldIntervalItemId(i), next[i]!.map((x) => ({ reps: "", weight: "", done: x.done, note: x.note.slice(0, 500) })))
        .catch(() => toast.error("No se pudo guardar la pasada"));
      return next;
    });
  };

  const plan: [string, string][] = [
    ...(field.distance ? [["Distancia", `${field.distance} ${field.unit}`] as [string, string]] : []),
    ...(field.duration ? [["Duración", field.duration] as [string, string]] : []),
    ...(field.effort ? [["Intensidad", `${field.effort}${field.rpe ? ` · RPE ${field.rpe}` : ""}`] as [string, string]] : []),
  ];

  const finish = async () => {
    setSaving(true);
    try {
      await completeFieldSession(sessionId, { realDistance, realTime, hrAvg, hrMax, notes, rpe });
      if (done) {
        toast.success("Guardado");
        navigate({ to: "/hoy" });
      } else {
        navigate({ to: "/celebracion", search: { sessionId } });
      }
    } catch {
      toast.error("No se pudo guardar la sesión");
      setSaving(false);
    }
  };

  const input: React.CSSProperties = { width: "100%", height: 44, border: "1px solid #E2E8F0", borderRadius: 10, padding: "0 12px", fontSize: 15, fontWeight: 600, color: "#111827", outline: "none", boxSizing: "border-box", background: "#FFFFFF" };
  const label: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: "#64748B", marginBottom: 5, display: "block" };
  const card: React.CSSProperties = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 16, padding: 16 };

  return (
    <div className="flex h-full flex-col" style={{ background: "#F8FAFC" }}>
      <div className="flex shrink-0 items-center" style={{ gap: 10, padding: "calc(env(safe-area-inset-top, 0px) + 12px) 16px 12px", background: "#FFFFFF", borderBottom: "1px solid #E2E8F0" }}>
        <button type="button" aria-label="Volver" onClick={() => navigate({ to: "/hoy" })} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}>
          <ChevronLeft size={22} color="#111827" />
        </button>
        <div className="flex flex-col" style={{ minWidth: 0 }}>
          <span className="truncate" style={{ fontSize: 16, fontWeight: 800, color: "#111827" }}>{name}</span>
          <span style={{ fontSize: 11, color: done ? "#16A34A" : "#94A3B8", fontWeight: done ? 700 : 400 }}>{done ? "Completada" : "Sesión de campo"}</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto" style={{ padding: 16, gap: 12 }}>
        {/* The coach's plan */}
        <div style={card}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 10 }}>Lo que te planificó tu coach</div>
          {plan.length ? (
            <div className="flex" style={{ gap: 8 }}>
              {plan.map(([k, v]) => (
                <div key={k} style={{ flex: 1, background: "#F8FAFC", borderRadius: 10, padding: "8px 10px", minWidth: 0 }}>
                  <div style={{ fontSize: 10, color: "#94A3B8" }}>{k}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginTop: 2 }}>{v}</div>
                </div>
              ))}
            </div>
          ) : null}
          {field.intervals?.length ? (
            <div className="flex flex-col" style={{ gap: 6, marginTop: 10 }}>
              {field.intervals.map((iv, i) => (
                <div key={i} className="flex items-center" style={{ fontSize: 13, color: "#111827", gap: 8 }}>
                  <span style={{ fontWeight: 700 }}>{iv.reps} × {iv.len}</span>
                  <span style={{ fontSize: 11, color: "#64748B", background: "#F1F5F9", borderRadius: 6, padding: "1px 6px" }}>Z{iv.zone}</span>
                  {iv.rest ? <span style={{ fontSize: 12, color: "#94A3B8" }}>pausa {iv.rest}</span> : null}
                </div>
              ))}
            </div>
          ) : null}
          {field.instructions?.trim() ? <p style={{ fontSize: 13, color: "#374151", lineHeight: 1.5, marginTop: 10, whiteSpace: "pre-wrap" }}>{field.instructions}</p> : null}
        </div>

        {/* Reps of each interval block */}
        {intervals.map((iv, i) => (
          <div key={`iv${i}`} style={card}>
            <div className="flex items-center" style={{ gap: 8, marginBottom: 10 }}>
              <span style={{ flex: 1, fontSize: 12, fontWeight: 700, color: "#374151" }}>Tus pasadas · {iv.reps} × {iv.len}</span>
              <span style={{ fontSize: 12, color: "#16A34A", fontWeight: 600 }}>{splits[i]?.filter((x) => x.done).length ?? 0}/{splits[i]?.length ?? 0}</span>
            </div>
            <div className="flex flex-col" style={{ gap: 8 }}>
              {splits[i]?.map((row, r) => (
                <div key={r} className="flex items-center" style={{ gap: 10 }}>
                  <span style={{ width: 22, fontSize: 13, fontWeight: 700, color: "#64748B", textAlign: "center" }}>{r + 1}</span>
                  <input
                    value={row.note}
                    onChange={(e) => updateSplit(i, r, { note: e.target.value })}
                    placeholder="Tiempo o RPE"
                    aria-label={`Pasada ${r + 1}`}
                    style={{ ...input, flex: 1, height: 42, fontSize: 16 }}
                  />
                  <button
                    type="button"
                    onClick={() => updateSplit(i, r, { done: !row.done })}
                    aria-label={row.done ? `Pasada ${r + 1} hecha` : `Marcar pasada ${r + 1} como hecha`}
                    aria-pressed={row.done}
                    className="flex items-center justify-center"
                    style={{ width: 42, height: 42, borderRadius: 10, border: row.done ? "none" : "1px solid #E2E8F0", background: row.done ? "#16A34A" : "#FFFFFF", cursor: "pointer", flexShrink: 0 }}
                  >
                    <CheckCircle2 size={20} color={row.done ? "#FFFFFF" : "#CBD5E1"} />
                  </button>
                </div>
              ))}
            </div>
            {iv.rest ? <div style={{ fontSize: 12, color: "#64748B", marginTop: 10 }}>Pausa entre pasadas: {iv.rest}</div> : null}
          </div>
        ))}

        {/* What they actually did */}
        <div style={card}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#374151", marginBottom: 12 }}>Lo que hiciste</div>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label><span style={label}>Distancia ({field.unit})</span><input inputMode="decimal" value={realDistance} onChange={(e) => setRealDistance(e.target.value)} placeholder={field.distance ? `Plan: ${field.distance}` : "0"} style={input} /></label>
            <label><span style={label}>Tiempo</span><input value={realTime} onChange={(e) => setRealTime(e.target.value)} placeholder={field.duration ? `Plan: ${field.duration}` : "45:00"} style={input} /></label>
            <label><span style={label}>Pulso promedio</span><input inputMode="numeric" value={hrAvg} onChange={(e) => setHrAvg(e.target.value)} placeholder="lpm" style={input} /></label>
            <label><span style={label}>Pulso máximo</span><input inputMode="numeric" value={hrMax} onChange={(e) => setHrMax(e.target.value)} placeholder="lpm" style={input} /></label>
          </div>
          {!done ? (
            <div style={{ marginTop: 14 }}>
              <span style={label}>¿Qué tan duro fue? (RPE)</span>
              <div className="grid" style={{ gridTemplateColumns: "repeat(10, 1fr)", gap: 4 }}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" onClick={() => setRpe(n)} style={{ height: 34, borderRadius: 8, border: 0, fontSize: 13, fontWeight: 700, cursor: "pointer", background: rpe === n ? "#111827" : "#F1F5F9", color: rpe === n ? "#FFFFFF" : "#64748B" }}>{n}</button>
                ))}
              </div>
            </div>
          ) : null}
          <label style={{ display: "block", marginTop: 14 }}>
            <span style={label}>Notas para tu coach</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cómo te sentiste, el terreno, el clima…" style={{ ...input, height: 72, padding: 10, fontWeight: 400, fontSize: 14, resize: "none" }} />
          </label>
        </div>
      </div>

      <div className="shrink-0" style={{ padding: "12px 16px calc(env(safe-area-inset-bottom, 0px) + 16px)", background: "#FFFFFF", borderTop: "1px solid #E2E8F0" }}>
        <button type="button" disabled={saving} onClick={finish} className="flex w-full items-center justify-center" style={{ height: 52, borderRadius: 14, border: 0, background: "#111827", color: "#FFFFFF", fontSize: 15, fontWeight: 700, gap: 8, cursor: "pointer", opacity: saving ? 0.7 : 1 }}>
          <CheckCircle2 size={18} color="#FFFFFF" />
          {saving ? "Guardando…" : done ? "Guardar cambios" : "Terminar sesión"}
        </button>
      </div>
    </div>
  );
}
