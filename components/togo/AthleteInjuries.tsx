import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, HeartPulse } from "@/components/togo/icons";
import {
  AVAILABILITY,
  PHASES,
  PHASE_LABEL,
  fetchAthleteInjuries,
  fetchInjuryUpdates,
  fmtDay,
  returnHint,
  type Injury,
  type InjuryUpdate,
} from "@/lib/injuries";

/**
 * Read-only injury history of a player: the coach's athlete profile and the player's own profile.
 * The current injury goes first with where it stands (phase bar, expected return, allowed work), then the history.
 */

const card: React.CSSProperties = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12 };
const sideLabel = (s: Injury["side"]) => (s === "izquierda" ? " izq." : s === "derecha" ? " der." : s === "ambas" ? " (ambos lados)" : "");

export function AvailabilityBadge({ injury, compact = false }: { injury: Pick<Injury, "availability" | "phase" | "estimatedReturn">; compact?: boolean }) {
  const a = AVAILABILITY[injury.availability];
  return (
    <span
      title={returnHint(injury) ?? a.label}
      style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: compact ? 10.5 : 11.5, fontWeight: 600, color: a.color, background: a.bg, borderRadius: 20, padding: compact ? "2px 7px" : "3px 9px", whiteSpace: "nowrap" }}
    >
      <HeartPulse size={compact ? 11 : 12} />
      {a.label}
    </span>
  );
}

function PhaseBar({ phase }: { phase: Injury["phase"] }) {
  const idx = PHASES.findIndex((p) => p.key === phase);
  return (
    <div>
      <div style={{ display: "flex", gap: 3 }}>
        {PHASES.map((p, i) => (
          <span key={p.key} style={{ flex: 1, height: 6, borderRadius: 3, background: i <= idx ? (phase === "alta" ? "#22C55E" : "#0272B7") : "#E2E8F0" }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "#94A3B8", marginTop: 4 }}>
        <span>Reposo</span>
        <span style={{ color: "#111827", fontWeight: 600 }}>{PHASE_LABEL[phase]}</span>
        <span>Alta</span>
      </div>
    </div>
  );
}

function Updates({ injuryId }: { injuryId: string }) {
  const [updates, setUpdates] = useState<InjuryUpdate[] | null>(null);
  useEffect(() => {
    fetchInjuryUpdates(injuryId).then(setUpdates);
  }, [injuryId]);
  if (!updates) return <p style={{ fontSize: 12, color: "#94A3B8" }}>Cargando…</p>;
  if (!updates.length) return <p style={{ fontSize: 12, color: "#94A3B8" }}>Sin novedades cargadas.</p>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {updates.map((u) => (
        <div key={u.id} style={{ borderLeft: "2px solid #E2E8F0", paddingLeft: 10 }}>
          <div style={{ fontSize: 11, color: "#94A3B8" }}>
            {fmtDay(u.createdAt)}
            {u.authorName ? ` · ${u.authorName}` : ""}
            {u.phase ? ` · ${PHASE_LABEL[u.phase]}` : ""}
          </div>
          <div style={{ fontSize: 13, color: "#111827", whiteSpace: "pre-wrap" }}>{u.note}</div>
          {u.allowedWork ? <div style={{ fontSize: 12, color: "#0272B7" }}>Puede: {u.allowedWork}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function AthleteInjuries({ athleteIds, viewer }: { athleteIds: string[]; viewer: "coach" | "athlete" }) {
  const [injuries, setInjuries] = useState<Injury[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const key = athleteIds.join(",");
  useEffect(() => {
    fetchAthleteInjuries(athleteIds).then((list) => {
      setInjuries(list);
      const current = list.find((i) => i.phase !== "alta");
      setOpen(current?.id ?? null);
    });
  }, [key]);

  if (!injuries) return <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>;
  if (!injuries.length)
    return (
      <div style={{ ...card, padding: 24, textAlign: "center" }}>
        <HeartPulse size={22} color="#CBD5E1" style={{ margin: "0 auto 8px" }} />
        <p style={{ fontSize: 13, color: "#94A3B8" }}>{viewer === "athlete" ? "No tenés lesiones registradas. ¡Seguí así!" : "Sin lesiones registradas."}</p>
      </div>
    );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {injuries.map((i) => {
        const current = i.phase !== "alta";
        const expanded = open === i.id;
        return (
          <div key={i.id} style={{ ...card, padding: 14, borderColor: current ? "#FDE68A" : "#E2E8F0" }}>
            <button type="button" onClick={() => setOpen(expanded ? null : i.id)} style={{ display: "flex", width: "100%", alignItems: "flex-start", gap: 10, textAlign: "left", background: "none", border: 0, padding: 0, cursor: "pointer" }}>
              {expanded ? <ChevronDown size={16} color="#94A3B8" style={{ marginTop: 2 }} /> : <ChevronRight size={16} color="#94A3B8" style={{ marginTop: 2 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>
                  {i.bodyZone}
                  {sideLabel(i.side)}
                  {i.injuryType ? <span style={{ fontWeight: 400, color: "#64748B" }}> · {i.injuryType}</span> : null}
                </div>
                <div style={{ fontSize: 12, color: "#94A3B8", marginTop: 2 }}>
                  {fmtDay(i.injuryDate)}
                  {i.context ? ` · en ${i.context}` : ""}
                  {i.phase === "alta" && i.returnedAt ? ` · alta ${fmtDay(i.returnedAt)}` : ""}
                </div>
              </div>
              {current ? <AvailabilityBadge injury={i} /> : <span style={{ fontSize: 11, color: "#15803D", fontWeight: 600 }}>Con alta</span>}
            </button>
            {expanded ? (
              <div style={{ marginTop: 12, paddingLeft: 26, display: "flex", flexDirection: "column", gap: 12 }}>
                {current ? <PhaseBar phase={i.phase} /> : null}
                {i.diagnosis ? <div style={{ fontSize: 13, color: "#374151" }}><b>Diagnóstico:</b> {i.diagnosis}</div> : null}
                {i.surgical ? <div style={{ fontSize: 13, color: "#374151" }}><b>Quirúrgica:</b> sí</div> : null}
                {current && returnHint(i) ? <div style={{ fontSize: 13, color: "#374151" }}><b>Vuelta:</b> {returnHint(i)}</div> : null}
                {current && i.allowedWork ? <div style={{ fontSize: 13, color: "#0272B7" }}><b>Puede trabajar:</b> {i.allowedWork}</div> : null}
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#111827", marginBottom: 6 }}>Evolución</div>
                  <Updates injuryId={i.id} />
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
      {viewer === "coach" ? <p style={{ fontSize: 11, color: "#94A3B8" }}>Las lesiones las carga el cuerpo médico del club.</p> : null}
    </div>
  );
}
