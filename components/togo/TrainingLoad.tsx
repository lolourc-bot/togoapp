import { useEffect, useMemo, useState } from "react";
import { Activity } from "@/components/togo/icons";
import { LOAD_STATUS, fetchLoadWindows, fetchWeeklyLoad, loadStatus, type LoadWindow, type WeekLoad } from "@/lib/load";

/**
 * Training load (RPE × minutes). `LoadBars` is the weekly bar chart (single series: total load, split shown on
 * hover); `TeamLoad` is the team table with each player's last 7 days vs their usual week and a status label;
 * `AthleteLoad` is one athlete's card.
 */

const BLUE = "#0272B7";
const card: React.CSSProperties = { background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 12 };
const fmtWeek = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}`;
};

export function StatusPill({ w }: { w: LoadWindow | undefined }) {
  const { status, ratio } = loadStatus(w);
  const s = LOAD_STATUS[status];
  return (
    <span title={s.hint} style={{ display: "inline-block", fontSize: 11, fontWeight: 600, color: s.color, background: s.bg, borderRadius: 20, padding: "3px 9px", whiteSpace: "nowrap" }}>
      {s.label}
      {ratio != null ? ` · ×${String(ratio).replace(".", ",")}` : ""}
    </span>
  );
}

export function LoadBars({ weeks }: { weeks: WeekLoad[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560;
  const H = 160;
  const pad = { l: 40, r: 8, t: 12, b: 24 };
  const totals = weeks.map((w) => w.sessionLoad + w.matchLoad);
  const max = Math.max(1, ...totals);
  const niceMax = Math.ceil(max / 500) * 500 || 500;
  const slot = (W - pad.l - pad.r) / weeks.length;
  const barW = Math.min(36, slot - 2);
  const y = (v: number) => pad.t + (1 - v / niceMax) * (H - pad.t - pad.b);
  const h = hover != null ? weeks[hover] : null;
  if (totals.every((t) => t === 0)) return <p style={{ fontSize: 12, color: "#94A3B8", padding: "20px 0", textAlign: "center" }}>Todavía no hay sesiones ni partidos puntuados.</p>;
  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Carga semanal" onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(niceMax * f)} y2={y(niceMax * f)} stroke="#EEF2F6" />
            <text x={pad.l - 6} y={y(niceMax * f) + 4} textAnchor="end" fontSize={10} fill="#94A3B8">{Math.round(niceMax * f)}</text>
          </g>
        ))}
        {weeks.map((w, i) => {
          const t = totals[i]!;
          const cx = pad.l + slot * i + slot / 2;
          const top = y(t);
          const base = y(0);
          const r = Math.min(4, (base - top) / 2);
          return (
            <g key={w.weekStart} onMouseEnter={() => setHover(i)}>
              <rect x={cx - slot / 2} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              {t > 0 ? (
                <path
                  d={`M${cx - barW / 2},${base} V${top + r} Q${cx - barW / 2},${top} ${cx - barW / 2 + r},${top} H${cx + barW / 2 - r} Q${cx + barW / 2},${top} ${cx + barW / 2},${top + r} V${base} Z`}
                  fill={BLUE}
                  opacity={hover == null || hover === i ? 1 : 0.55}
                />
              ) : null}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize={10} fill={i === weeks.length - 1 ? "#111827" : "#94A3B8"}>
                {i === weeks.length - 1 ? "Esta sem." : fmtWeek(w.weekStart)}
              </text>
            </g>
          );
        })}
      </svg>
      {h ? (
        <div style={{ position: "absolute", top: 0, left: `${((pad.l + slot * hover! + slot / 2) / W) * 100}%`, transform: "translate(-50%, -100%)", background: "#111827", color: "#FFF", borderRadius: 8, padding: "6px 10px", fontSize: 12, whiteSpace: "nowrap", pointerEvents: "none" }}>
          <b>{h.sessionLoad + h.matchLoad}</b> · sesiones {h.sessionLoad} · partidos {h.matchLoad}
        </div>
      ) : null}
    </div>
  );
}

const Explainer = () => (
  <p style={{ fontSize: 11, color: "#94A3B8", lineHeight: 1.5 }}>
    Carga = qué tan duro fue (1 a 10, lo marca el atleta al terminar) × minutos. Se compara la carga de los últimos 7 días con su semana habitual
    (promedio de las últimas 4). Un pico por encima de ×1,5 es cuando más sube el riesgo de lesión.
  </p>
);

export function AthleteLoad({ athleteId }: { athleteId: string }) {
  const [weeks, setWeeks] = useState<WeekLoad[] | null>(null);
  const [w, setW] = useState<LoadWindow | undefined>(undefined);
  useEffect(() => {
    fetchWeeklyLoad([athleteId], 6).then(setWeeks);
    fetchLoadWindows([athleteId]).then((m) => setW(m.get(athleteId)));
  }, [athleteId]);
  if (!weeks) return null;
  return (
    <div style={{ ...card, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="flex items-center" style={{ gap: 8 }}>
        <Activity size={15} color="#94A3B8" />
        <span style={{ flex: 1, fontSize: 13, fontWeight: 700, color: "#111827" }}>Carga semanal</span>
        <StatusPill w={w} />
      </div>
      {w ? (
        <div style={{ fontSize: 12, color: "#475569" }}>
          Últimos 7 días: <b>{w.acute}</b> · semana habitual: <b>{w.chronic}</b>
          {w.unrated ? <span style={{ color: "#94A3B8" }}> · {w.unrated} sin puntuar</span> : null}
        </div>
      ) : null}
      <LoadBars weeks={weeks} />
      <Explainer />
    </div>
  );
}

export function TeamLoad({ members }: { members: { id: string; name: string }[] }) {
  const [windows, setWindows] = useState<Map<string, LoadWindow> | null>(null);
  const [weeks, setWeeks] = useState<WeekLoad[]>([]);
  const key = members.map((m) => m.id).join(",");
  useEffect(() => {
    const ids = members.map((m) => m.id);
    fetchLoadWindows(ids).then(setWindows);
    fetchWeeklyLoad(ids, 6).then(setWeeks);
  }, [key]);

  const rows = useMemo(() => {
    const order = { pico: 0, alta: 1, optima: 2, baja: 3, sin_datos: 4 };
    return members
      .map((m) => ({ ...m, w: windows?.get(m.id), st: loadStatus(windows?.get(m.id)) }))
      .sort((a, b) => order[a.st.status] - order[b.st.status] || (b.st.ratio ?? 0) - (a.st.ratio ?? 0));
  }, [members, windows]);

  if (!windows) return <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>;
  const alerts = rows.filter((r) => r.st.status === "pico").length;
  return (
    <div className="flex flex-col" style={{ gap: 14 }}>
      {alerts ? (
        <div style={{ ...card, padding: "10px 14px", borderColor: "#FECACA", background: "#FEF2F2", fontSize: 13, color: "#991B1B" }}>
          ⚠️ {alerts === 1 ? "1 jugador tiene" : `${alerts} jugadores tienen`} un pico de carga esta semana. Conviene bajarle la intensidad o charlarlo con el cuerpo médico.
        </div>
      ) : null}
      <div style={{ ...card, padding: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 6 }}>Carga del equipo por semana</div>
        <LoadBars weeks={weeks} />
      </div>
      <div style={{ ...card, overflow: "hidden" }}>
        <div className="grid" style={{ gridTemplateColumns: "2fr 1fr 1fr 1.4fr", padding: "10px 16px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", fontSize: 11, fontWeight: 600, color: "#94A3B8" }}>
          <span>Jugador</span>
          <span style={{ textAlign: "right" }}>Últ. 7 días</span>
          <span style={{ textAlign: "right" }}>Semana habitual</span>
          <span style={{ textAlign: "right" }}>Estado</span>
        </div>
        {rows.map((r, i) => (
          <div key={r.id} className="grid items-center" style={{ gridTemplateColumns: "2fr 1fr 1fr 1.4fr", padding: "10px 16px", borderBottom: i < rows.length - 1 ? "1px solid #F8FAFC" : "none", fontSize: 13 }}>
            <span style={{ color: "#111827", fontWeight: 500 }}>
              {r.name}
              {r.w?.unrated ? <span style={{ fontSize: 11, color: "#94A3B8" }}> · {r.w.unrated} sin puntuar</span> : null}
            </span>
            <span style={{ textAlign: "right", color: "#111827", fontWeight: 700 }}>{r.w?.acute ?? 0}</span>
            <span style={{ textAlign: "right", color: "#374151" }}>{r.w?.chronic ?? 0}</span>
            <span style={{ textAlign: "right" }}>
              <StatusPill w={r.w} />
            </span>
          </div>
        ))}
      </div>
      <Explainer />
    </div>
  );
}
