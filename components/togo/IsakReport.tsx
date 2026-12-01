import { useState } from "react";
import { FAT_EQUATIONS, GROUP_LABEL, SITES, SKINFOLDS, SITE, fmt1, somatotypeCategory, type SiteGroup, type Somatotype } from "@/lib/isak";
import type { Measurement } from "@/lib/nutrition";

/**
 * Informe ISAK of one measurement: headline numbers (vs the previous ISAK), somatotype + somatochart with the
 * history, skinfold profile (this vs previous) and every measured value.
 */

const card: React.CSSProperties = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12 };
const BLUE = "#0272B7";
const PREV = "#B6C2D1";
const fmtDay = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)}/${Number(m)}/${y?.slice(2)}`;
};
const somaText = (s: Somatotype) => `${fmt1(s.endo)} – ${fmt1(s.meso)} – ${fmt1(s.ecto)}`;

function Tile({ label, value, unit, d, digits = 1 }: { label: string; value: number | null; unit: string; d: number | null; digits?: number }) {
  return (
    <div style={{ padding: "10px 12px", minWidth: 0 }}>
      <div style={{ fontSize: 17, fontWeight: 800, color: "#111827", whiteSpace: "nowrap" }}>
        {fmt1(value, digits)}
        {value != null && unit ? <span style={{ fontSize: 11, fontWeight: 600, color: "#64748B" }}> {unit}</span> : null}
      </div>
      <div style={{ fontSize: 11, color: "#94A3B8" }}>
        {label}
        {d != null && Math.abs(d) >= 10 ** -digits / 2 ? <span style={{ color: "#475569" }}> · {d > 0 ? "+" : ""}{fmt1(d, digits)}</span> : null}
      </div>
    </div>
  );
}

/**
 * Heath-Carter somatochart. X = ecto − endo, Y = 2·meso − (endo + ecto); Y is drawn at 1/√3 so the 7-1-1, 1-7-1 and
 * 1-1-7 poles form an equilateral triangle, outlined with arcs (Reuleaux) as in the classic chart.
 */
export function Somatochart({ points }: { points: { date: string; s: Somatotype }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const k = 15;
  const W = 340;
  const cx = W / 2;
  const cy = 0;
  const px = (X: number) => cx + X * k;
  const py = (Y: number) => cy - (Y * k) / Math.sqrt(3);
  const endo = { x: px(-6), y: py(-6) };
  const meso = { x: px(0), y: py(12) };
  const ecto = { x: px(6), y: py(-6) };
  const R = 12 * k;
  const centre = { x: px(0), y: py(0) };
  const opposite = (p: { x: number; y: number }) => {
    const dx = centre.x - p.x;
    const dy = centre.y - p.y;
    const len = Math.hypot(dx, dy);
    return { x: p.x + (dx / len) * R, y: p.y + (dy / len) * R };
  };
  const path = points.map((p, i) => `${i ? "L" : "M"}${px(p.s.x).toFixed(1)},${py(p.s.y).toFixed(1)}`).join(" ");
  const h = hover != null ? points[hover] : null;
  // Fit the outline plus any point beyond it (very mesomorphic players sit above the 1-7-1 pole).
  const ys = points.map((p) => py(p.s.y));
  const top = Math.min(meso.y - 20, ...ys.map((y) => y - 12));
  const bottom = Math.max(centre.y + (opposite(meso).y - centre.y) + 24, ...ys.map((y) => y + 12));
  const H = bottom - top;
  return (
    <div style={{ position: "relative", maxWidth: 340, margin: "0 auto" }}>
      <svg viewBox={`0 ${top} ${W} ${H}`} width="100%" role="img" aria-label="Somatocarta" onMouseLeave={() => setHover(null)}>
        <path
          d={`M${endo.x},${endo.y} A${R},${R} 0 0 1 ${meso.x},${meso.y} A${R},${R} 0 0 1 ${ecto.x},${ecto.y} A${R},${R} 0 0 1 ${endo.x},${endo.y} Z`}
          fill="#F8FAFC"
          stroke="#CBD5E1"
          strokeWidth={1}
        />
        {[endo, meso, ecto].map((p, i) => {
          const o = opposite(p);
          return <line key={i} x1={p.x} y1={p.y} x2={o.x} y2={o.y} stroke="#E2E8F0" strokeWidth={1} />;
        })}
        <text x={endo.x - 6} y={endo.y + 4} fontSize={10.5} fill="#64748B" textAnchor="end">Endo</text>
        <text x={meso.x} y={meso.y - 8} fontSize={10.5} fill="#64748B" textAnchor="middle">Meso</text>
        <text x={ecto.x + 6} y={ecto.y + 4} fontSize={10.5} fill="#64748B" textAnchor="start">Ecto</text>
        {points.length > 1 ? <path d={path} fill="none" stroke={PREV} strokeWidth={1.5} strokeDasharray="3 3" /> : null}
        {points.map((p, i) => {
          const last = i === points.length - 1;
          return (
            <g key={p.date + i}>
              <circle cx={px(p.s.x)} cy={py(p.s.y)} r={last ? 6 : 4} fill={last ? BLUE : PREV} stroke="#FFF" strokeWidth={2} />
              <circle cx={px(p.s.x)} cy={py(p.s.y)} r={12} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {h ? (
        <div style={{ position: "absolute", left: `${(px(h.s.x) / W) * 100}%`, top: `${((py(h.s.y) - top) / H) * 100}%`, transform: "translate(-50%, calc(-100% - 10px))", background: "#111827", color: "#FFF", borderRadius: 8, padding: "5px 9px", fontSize: 12, whiteSpace: "nowrap", pointerEvents: "none" }}>
          <b>{somaText(h.s)}</b> · {fmtDay(h.date)}
        </div>
      ) : null}
    </div>
  );
}

/** Skinfold profile: one row per site, this measurement vs the previous one. */
function SkinfoldProfile({ cur, prev, curDate, prevDate }: { cur: Partial<Record<string, number>>; prev: Partial<Record<string, number>> | null; curDate: string; prevDate: string | null }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(10, ...SKINFOLDS.map((k) => Math.max(cur[k] ?? 0, prev?.[k] ?? 0)));
  const sites = SKINFOLDS.filter((k) => cur[k] != null || prev?.[k] != null);
  if (!sites.length) return null;
  return (
    <div>
      {prev ? (
        <div className="flex items-center" style={{ gap: 14, fontSize: 11, color: "#64748B", marginBottom: 8 }}>
          <span className="inline-flex items-center" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: BLUE }} />{fmtDay(curDate)}</span>
          <span className="inline-flex items-center" style={{ gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: PREV }} />{prevDate ? fmtDay(prevDate) : "Anterior"}</span>
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {sites.map((k) => {
          const c = cur[k] ?? null;
          const p = prev?.[k] ?? null;
          const d = c != null && p != null ? c - p : null;
          return (
            <div key={k} className="grid items-center" style={{ gridTemplateColumns: "112px 1fr 74px", gap: 8, position: "relative" }} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}>
              <span style={{ fontSize: 12, color: "#374151", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{SITE[k as keyof typeof SITE].label}</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                {c != null ? <div style={{ height: prev ? 7 : 10, width: `${(c / max) * 100}%`, background: BLUE, borderRadius: "0 4px 4px 0" }} /> : null}
                {p != null ? <div style={{ height: 7, width: `${(p / max) * 100}%`, background: PREV, borderRadius: "0 4px 4px 0" }} /> : null}
              </div>
              <span style={{ fontSize: 12, color: "#111827", textAlign: "right", whiteSpace: "nowrap" }}>
                {fmt1(c)}
                {d != null && Math.abs(d) >= 0.05 ? <span style={{ fontSize: 10.5, color: "#64748B" }}> {d > 0 ? "+" : ""}{fmt1(d)}</span> : null}
              </span>
              {hover === k && p != null ? (
                <div style={{ position: "absolute", right: 80, top: -26, background: "#111827", color: "#FFF", borderRadius: 8, padding: "4px 8px", fontSize: 11.5, whiteSpace: "nowrap", pointerEvents: "none", zIndex: 1 }}>
                  {fmt1(c)} mm ahora · {fmt1(p)} mm antes
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <p style={{ fontSize: 10.5, color: "#94A3B8", marginTop: 6 }}>Pliegues en mm.</p>
    </div>
  );
}

export function IsakReport({ measurements }: { measurements: Measurement[] }) {
  const isak = measurements.filter((m) => m.protocol === "isak" && m.results);
  const [idx, setIdx] = useState(isak.length - 1);
  if (!isak.length) return null;
  const i = Math.min(idx, isak.length - 1);
  const m = isak[i]!;
  const r = m.results!;
  const p = i > 0 ? isak[i - 1]!.results : null;
  const dd = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null ? null : a - b);
  const history = isak.slice(0, i + 1).filter((x) => x.results?.somatotype).map((x) => ({ date: x.measuredAt, s: x.results!.somatotype! }));
  const eqLabel = FAT_EQUATIONS.find((e) => e.key === r.fatEquation)?.label ?? "";
  const groups: SiteGroup[] = ["basicas", "pliegues", "perimetros", "diametros"];

  return (
    <div style={{ ...card, padding: 14 }}>
      <div className="flex items-center" style={{ gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginRight: 6 }}>Informe ISAK</span>
        {isak.map((x, j) => (
          <button key={x.id} type="button" onClick={() => setIdx(j)} style={{ height: 26, padding: "0 10px", borderRadius: 13, fontSize: 11.5, cursor: "pointer", border: `1px solid ${j === i ? BLUE : "#E2E8F0"}`, background: j === i ? "#E8F3FA" : "#FFF", color: j === i ? BLUE : "#475569" }}>
            {fmtDay(x.measuredAt)}
          </button>
        ))}
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))", border: "1px solid #F1F5F9", borderRadius: 10, marginBottom: 6 }}>
        <Tile label="Σ6 pliegues" value={r.sum6} unit="mm" d={dd(r.sum6, p?.sum6)} />
        <Tile label="Σ8 pliegues" value={r.sum8} unit="mm" d={dd(r.sum8, p?.sum8)} />
        <Tile label="% grasa" value={r.fatPct} unit="%" d={dd(r.fatPct, p?.fatPct)} />
        <Tile label="Masa grasa" value={r.fatMassKg} unit="kg" d={dd(r.fatMassKg, p?.fatMassKg)} />
        <Tile label="Masa magra" value={r.leanMassKg} unit="kg" d={dd(r.leanMassKg, p?.leanMassKg)} />
        <Tile label="IMC" value={r.bmi} unit="" d={dd(r.bmi, p?.bmi)} />
        <Tile label="Cintura/cadera" value={r.waistHip} unit="" d={dd(r.waistHip, p?.waistHip)} digits={2} />
      </div>
      <p style={{ fontSize: 10.5, color: "#94A3B8", marginBottom: 14 }}>
        {r.fatPct != null ? `% grasa por ${eqLabel}. ` : ""}La comparación es contra la medición ISAK anterior{p ? ` (${fmtDay(isak[i - 1]!.measuredAt)})` : ""}.
      </p>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 18 }}>
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827" }}>Somatotipo</div>
          {r.somatotype ? (
            <>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#111827", marginTop: 4 }}>{somaText(r.somatotype)}</div>
              <div style={{ fontSize: 12, color: "#475569", marginBottom: 4 }}>{somatotypeCategory(r.somatotype)} · endo – meso – ecto</div>
              <Somatochart points={history} />
            </>
          ) : (
            <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 6 }}>Para el somatotipo hacen falta talla, peso, pliegues de tríceps, subescapular, supraespinal y pantorrilla, brazo flexionado, pantorrilla y los diámetros de húmero y fémur.</p>
          )}
        </div>
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "#111827", marginBottom: 8 }}>Perfil de pliegues</div>
          <SkinfoldProfile cur={r.values} prev={p?.values ?? null} curDate={m.measuredAt} prevDate={i > 0 ? isak[i - 1]!.measuredAt : null} />
        </div>
      </div>

      <details style={{ marginTop: 14 }}>
        <summary style={{ fontSize: 12, color: BLUE, cursor: "pointer", fontWeight: 600 }}>Ver todas las medidas</summary>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginTop: 10 }}>
          {groups.map((g) => (
            <div key={g}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#94A3B8", marginBottom: 4 }}>{GROUP_LABEL[g]}</div>
              {SITES.filter((s) => s.group === g && r.values[s.key] != null).map((s) => (
                <div key={s.key} className="flex" style={{ fontSize: 12, padding: "3px 0", borderBottom: "1px solid #F8FAFC" }}>
                  <span style={{ flex: 1, color: "#374151" }}>{s.label}</span>
                  <span style={{ color: "#111827", fontWeight: 600 }}>{fmt1(r.values[s.key])} {s.unit}</span>
                </div>
              ))}
              {g === "perimetros" && (r.armCorrected != null || r.calfCorrected != null) ? (
                <>
                  {r.armCorrected != null ? <div className="flex" style={{ fontSize: 12, padding: "3px 0" }}><span style={{ flex: 1, color: "#374151" }}>Brazo corregido</span><span style={{ fontWeight: 600 }}>{fmt1(r.armCorrected)} cm</span></div> : null}
                  {r.calfCorrected != null ? <div className="flex" style={{ fontSize: 12, padding: "3px 0" }}><span style={{ flex: 1, color: "#374151" }}>Pantorrilla corregida</span><span style={{ fontWeight: 600 }}>{fmt1(r.calfCorrected)} cm</span></div> : null}
                </>
              ) : null}
            </div>
          ))}
        </div>
        {m.notes ? <p style={{ fontSize: 12, color: "#64748B", marginTop: 10 }}>Observaciones: {m.notes}</p> : null}
        <p style={{ fontSize: 10.5, color: "#94A3B8", marginTop: 8 }}>Valor final por sitio: promedio de 2 tomas o mediana de 3 (ISAK). {m.authorName ? `Midió: ${m.authorName}.` : ""}</p>
      </details>
    </div>
  );
}
