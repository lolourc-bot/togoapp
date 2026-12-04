import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trophy } from "@/components/togo/icons";
import { RPE_LABEL, fetchMyUnratedMatches, rateMatch } from "@/lib/load";

/**
 * Athlete home: "¿Qué tan duro fue el partido?" for matches played in the last days that the player hasn't rated
 * yet (club players). One tap saves it; the card disappears when there's nothing left to rate.
 */
export function PendingMatchRpe() {
  const [pending, setPending] = useState<{ matchId: string; date: string; rival: string; minutes: number }[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    fetchMyUnratedMatches().then(setPending);
  }, []);
  const m = pending[0];
  if (!m) return null;
  const [, mo, d] = m.date.split("-");
  return (
    <div style={{ margin: "12px 16px 0", background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 14 }}>
      <div className="flex items-center" style={{ gap: 8, marginBottom: 4 }}>
        <Trophy size={15} color="#0272B7" />
        <span style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>¿Qué tan duro fue el partido?</span>
      </div>
      <p style={{ fontSize: 12, color: "#64748B", marginBottom: 10 }}>
        vs {m.rival} · {Number(d)}/{Number(mo)} · jugaste {m.minutes}'{hover ? ` · ${hover}: ${RPE_LABEL[hover]}` : ""}
      </p>
      <div className="grid" style={{ gridTemplateColumns: "repeat(10, 1fr)", gap: 4 }} onMouseLeave={() => setHover(null)}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
          <button
            key={v}
            type="button"
            aria-label={`${v}: ${RPE_LABEL[v]}`}
            onMouseEnter={() => setHover(v)}
            onClick={() =>
              rateMatch(m.matchId, v)
                .then(() => {
                  toast.success("¡Gracias! Tu entrenador ya lo ve.");
                  setPending((p) => p.slice(1));
                })
                .catch(() => toast.error("No se pudo guardar"))
            }
            style={{ height: 34, borderRadius: 8, fontSize: 13, fontWeight: 600, border: "1px solid #E2E8F0", background: "#FFF", color: "#475569", cursor: "pointer" }}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}
