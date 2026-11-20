import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { AvailabilityBadge } from "./AthleteInjuries";
import { StatusPill } from "./TrainingLoad";
import { fetchActiveInjuriesByAthlete, type Injury } from "@/lib/injuries";
import { fetchLoadWindows, type LoadWindow } from "@/lib/load";
import { fetchPlayerStats, type PlayerStats } from "@/lib/matches";
import { fmtNum } from "@/lib/nutrition";

/**
 * Club team → Seguimiento: one row per player with what the coaching staff follows day to day — availability
 * (injuries), latest wellness check-in, latest body data, minutes in the last 30 days and training load.
 */

type Member = { id: string; name: string };
type Wellness = { date: string; energy: number | null; sleep: number | null; body: number | null };
type Body = { measured_at: string; weight_kg: number | null; body_fat_pct: number | null };

const fmtDay = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)}/${Number(m)}`;
};
const isLow = (v: number | null) => v != null && v <= 1;

export function TeamFollowUp({ members }: { members: Member[] }) {
  const [injuries, setInjuries] = useState<Map<string, Injury>>(new Map());
  const [wellness, setWellness] = useState<Map<string, Wellness>>(new Map());
  const [body, setBody] = useState<Map<string, Body>>(new Map());
  const [minutes, setMinutes] = useState<Map<string, PlayerStats>>(new Map());
  const [load, setLoad] = useState<Map<string, LoadWindow>>(new Map());
  const [loading, setLoading] = useState(true);
  const ids = members.map((m) => m.id);
  const key = ids.join(",");

  useEffect(() => {
    if (!ids.length) {
      setLoading(false);
      return;
    }
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const sinceIso = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")}`;
    Promise.all([
      fetchActiveInjuriesByAthlete(ids),
      supabase.from("wellness_checkins").select("athlete_id, date, energy, sleep, body").in("athlete_id", ids).order("date", { ascending: false }),
      supabase.from("athlete_measurements").select("athlete_id, measured_at, weight_kg, body_fat_pct").in("athlete_id", ids).order("measured_at", { ascending: false }),
      fetchPlayerStats(ids, sinceIso),
      fetchLoadWindows(ids),
    ]).then(([inj, w, b, m, l]) => {
      setInjuries(inj);
      const wm = new Map<string, Wellness>();
      for (const r of (w.data ?? []) as (Wellness & { athlete_id: string })[]) if (!wm.has(r.athlete_id)) wm.set(r.athlete_id, r);
      setWellness(wm);
      const bm = new Map<string, Body>();
      for (const r of (b.data ?? []) as (Body & { athlete_id: string })[]) if (!bm.has(r.athlete_id)) bm.set(r.athlete_id, { ...r, weight_kg: r.weight_kg == null ? null : Number(r.weight_kg), body_fat_pct: r.body_fat_pct == null ? null : Number(r.body_fat_pct) });
      setBody(bm);
      setMinutes(m);
      setLoad(l);
      setLoading(false);
    });
  }, [key]);

  if (loading) return <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>;
  if (!members.length) return <p style={{ fontSize: 13, color: "#94A3B8" }}>El equipo todavía no tiene jugadores.</p>;

  const out = members.filter((m) => injuries.get(m.id)?.availability === "no_disponible").length;
  const limited = members.filter((m) => injuries.get(m.id)?.availability === "limitado").length;
  const cols = "1.6fr 1.1fr 1.2fr 1fr 0.7fr 1.2fr";

  return (
    <div className="flex flex-col" style={{ gap: 12 }}>
      <div className="flex" style={{ gap: 10 }}>
        {[
          ["Disponibles", members.length - out - limited, "#15803D"],
          ["Limitados", limited, "#B45309"],
          ["No disponibles", out, "#B91C1C"],
        ].map(([l, v, c]) => (
          <div key={l as string} style={{ flex: 1, background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "12px 14px" }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: c as string }}>{v as number}</div>
            <div style={{ fontSize: 12, color: "#64748B" }}>{l as string}</div>
          </div>
        ))}
      </div>
      <div style={{ background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 12, overflow: "auto" }}>
        <div className="grid" style={{ gridTemplateColumns: cols, gap: 8, padding: "10px 16px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", fontSize: 11, fontWeight: 600, color: "#94A3B8", minWidth: 720 }}>
          <span>Jugador</span>
          <span>Disponibilidad</span>
          <span>Último bienestar</span>
          <span>Peso / % grasa</span>
          <span style={{ textAlign: "right" }}>Min. 30 d</span>
          <span style={{ textAlign: "right" }}>Carga</span>
        </div>
        {members.map((m, i) => {
          const inj = injuries.get(m.id);
          const w = wellness.get(m.id);
          const b = body.get(m.id);
          return (
            <div key={m.id} className="grid items-center" style={{ gridTemplateColumns: cols, gap: 8, padding: "10px 16px", borderBottom: i < members.length - 1 ? "1px solid #F8FAFC" : "none", fontSize: 12.5, minWidth: 720 }}>
              <Link to="/atletas/$athleteId" params={{ athleteId: m.id }} style={{ fontWeight: 600, color: "#111827" }}>{m.name}</Link>
              <span>{inj ? <AvailabilityBadge injury={inj} compact /> : <span style={{ fontSize: 11, color: "#16A34A" }}>Disponible</span>}</span>
              <span style={{ color: w ? "#374151" : "#CBD5E1" }}>
                {w ? (
                  <>
                    {fmtDay(w.date)} · E{w.energy ?? "–"} S{w.sleep ?? "–"} C{w.body ?? "–"}
                    {isLow(w.energy) || isLow(w.sleep) || isLow(w.body) ? <span title="Algún valor bajo" style={{ marginLeft: 4 }}>⚠️</span> : null}
                  </>
                ) : (
                  "Sin datos"
                )}
              </span>
              <span style={{ color: b ? "#374151" : "#CBD5E1" }}>{b ? `${fmtNum(b.weight_kg, "kg")} · ${fmtNum(b.body_fat_pct, "%")}` : "Sin medir"}</span>
              <span style={{ textAlign: "right", fontWeight: 700, color: "#111827" }}>{minutes.get(m.id)?.minutes ?? 0}'</span>
              <span style={{ textAlign: "right" }}><StatusPill w={load.get(m.id)} /></span>
            </div>
          );
        })}
      </div>
      <p style={{ fontSize: 11, color: "#94A3B8" }}>Bienestar: E = energía, S = sueño, C = cuerpo. Tocá un jugador para ver su ficha completa.</p>
    </div>
  );
}
