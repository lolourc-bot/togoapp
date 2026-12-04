import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Compass, KeyRound } from "@/components/togo/icons";
import { linkWithCoachCode } from "@/lib/inquiries";
import { setUserContext } from "@/lib/user-context";
import { syncStripeSubscriptionQuantity } from "@/lib/billing-stripe";
import { syncMpSubscriptionAmount } from "@/lib/billing-mp";

const ERRORS: Record<string, string> = {
  invalid_code: "Ese código no existe. Revisalo con tu coach.",
  own_code: "Ese es tu propio código de coach.",
  coach_full: "Tu coach no tiene lugar en su plan ahora. Avisale para que lo amplíe.",
};

/**
 * "Hoy" for someone with no coach and no program yet: the screen stays blurred behind this card, which lets them
 * link with their coach's code or go find one in the marketplace.
 */
export function LinkCoachGate() {
  const [code, setCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

  const submit = async () => {
    if (clean.length !== 6 || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { coachId } = await linkWithCoachCode(clean);
      setUserContext({ type: "coached_athlete" });
      // The coach's plan follows their athlete count; both calls no-op when the coach isn't on that processor.
      await Promise.allSettled([syncStripeSubscriptionQuantity({ data: { coachId } }), syncMpSubscriptionAmount({ data: { coachId } })]);
      window.location.href = "/hoy";
    } catch (e) {
      setError(ERRORS[(e as Error).message] ?? "No se pudo vincular. Probá de nuevo.");
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center justify-center" style={{ position: "absolute", inset: 0, zIndex: 60, background: "rgba(248,250,252,0.55)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)", padding: 20 }}>
      <div className="flex flex-col" style={{ width: "100%", background: "#FFFFFF", borderRadius: 20, boxShadow: "0 16px 48px rgba(15,23,42,0.18)", padding: "24px 20px 20px", gap: 14 }}>
        <span className="flex items-center justify-center" style={{ width: 44, height: 44, borderRadius: 12, background: "#F1F5F9", alignSelf: "center" }}>
          <KeyRound size={20} color="#111827" />
        </span>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#111827" }}>Vinculá a tu coach</div>
          <p style={{ fontSize: 13, color: "#64748B", marginTop: 6, lineHeight: 1.5 }}>Escribí el código que te pasó tu coach y acá vas a ver tus entrenamientos de cada día.</p>
        </div>
        <input
          value={clean}
          onChange={(e) => { setCode(e.target.value); setError(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          placeholder="ABC123"
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="Código del coach"
          style={{ height: 52, border: `1px solid ${error ? "#FCA5A5" : "#E2E8F0"}`, borderRadius: 12, textAlign: "center", fontSize: 22, fontWeight: 800, letterSpacing: 6, color: "#111827", outline: "none", fontFamily: "ui-monospace, monospace" }}
        />
        {error ? <p style={{ fontSize: 12, color: "#DC2626", textAlign: "center", marginTop: -6 }}>{error}</p> : null}
        <button type="button" disabled={clean.length !== 6 || saving} onClick={submit} style={{ height: 48, borderRadius: 12, border: "none", background: "#111827", color: "#FFFFFF", fontSize: 15, fontWeight: 700, opacity: clean.length !== 6 || saving ? 0.4 : 1, cursor: clean.length === 6 ? "pointer" : "default" }}>
          {saving ? "Vinculando…" : "Vincular"}
        </button>
        <div className="flex items-center" style={{ gap: 10, margin: "2px 0" }}>
          <span className="flex-1" style={{ height: 1, background: "#F1F5F9" }} />
          <span style={{ fontSize: 11, color: "#94A3B8" }}>¿No tenés coach?</span>
          <span className="flex-1" style={{ height: 1, background: "#F1F5F9" }} />
        </div>
        <Link to="/explorar" className="flex items-center justify-center" style={{ height: 46, borderRadius: 12, border: "1px solid #E2E8F0", color: "#374151", fontSize: 14, fontWeight: 600, gap: 8, textDecoration: "none" }}>
          <Compass size={16} color="#64748B" /> Buscar en el Marketplace
        </Link>
      </div>
    </div>
  );
}
