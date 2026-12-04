import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ShieldCheck } from "@/components/togo/icons";
import { acceptMyConsent, fetchMyConsent, visibilityFor, type MyConsent } from "@/lib/data-consent";

/**
 * First entry of a club / gym athlete: before using the app they accept, explicitly, who in the institution sees
 * which of their data (health data included). Blocks the app until accepted; recorded with date and version.
 */
export function InstitutionConsentGate() {
  const [consent, setConsent] = useState<MyConsent | null>(null);
  const [agree, setAgree] = useState(false);
  const [guardian, setGuardian] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMyConsent().then((c) => alive && setConsent(c)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!consent?.needed) return null;
  const club = consent.mode === "club";
  const rows = visibilityFor(consent.mode);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="consent-title" className="fixed inset-0 flex flex-col" style={{ background: "#FFFFFF", zIndex: 200 }}>
      <div style={{ flex: 1, overflowY: "auto", padding: "28px 20px 16px", maxWidth: 560, width: "100%", margin: "0 auto" }}>
        <ShieldCheck size={28} color="#0272B7" />
        <h1 id="consent-title" style={{ fontSize: 21, fontWeight: 800, color: "#111827", marginTop: 10, lineHeight: 1.25 }}>
          Tus datos en {consent.institutionName}
        </h1>
        <p style={{ fontSize: 13.5, color: "#475569", lineHeight: 1.6, marginTop: 8 }}>
          {club ? "Tu club" : "Tu gimnasio"} usa TOGO para acompañarte. Antes de empezar, mirá quién va a poder ver tus datos.
          {club ? " Algunos son datos de salud (lesiones, nutrición, bienestar), así que necesitamos tu consentimiento expreso." : ""}
        </p>

        <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "10px 12px", background: "#F8FAFC" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>Vos</div>
            <div style={{ fontSize: 12.5, color: "#475569", lineHeight: 1.55, marginTop: 2 }}>Ves todo lo tuyo: sesiones, progreso{club ? ", partidos, lesiones y nutrición" : ""}.</div>
          </div>
          {rows.map((r) => (
            <div key={r.role} style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "10px 12px" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#111827" }}>{r.role}</div>
              <div style={{ fontSize: 12.5, color: "#475569", lineHeight: 1.55, marginTop: 2 }}>{r.sees}</div>
            </div>
          ))}
        </div>

        <p style={{ fontSize: 12, color: "#64748B", lineHeight: 1.6, marginTop: 14 }}>
          Nadie fuera de {consent.institutionName} ve estos datos, y TOGO no los vende. {club ? "El club" : "El gimnasio"} es responsable de cómo los usa su personal. Podés pedir acceder, corregir o borrar tus datos, o retirar este consentimiento, escribiéndole a {club ? "tu club" : "tu gimnasio"} o a togo.training@gmail.com. Si lo retirás, puede que {club ? "el club" : "el gimnasio"} no pueda seguir tu entrenamiento por la app.{" "}
          <a href="/legal#instituciones" target="_blank" rel="noreferrer" style={{ color: "#0272B7", textDecoration: "underline" }}>Términos y Privacidad</a>
        </p>
      </div>

      <div style={{ borderTop: "1px solid #E2E8F0", padding: "14px 20px calc(14px + env(safe-area-inset-bottom))", maxWidth: 560, width: "100%", margin: "0 auto" }}>
        <label className="flex" style={{ gap: 10, fontSize: 13, color: "#111827", lineHeight: 1.5, cursor: "pointer", alignItems: "flex-start" }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 3, width: 16, height: 16 }} />
          <span>Leí y acepto que estas personas de {consent.institutionName} vean y carguen estos datos míos{club ? ", incluidos mis datos de salud" : ""}, y los Términos y la Política de Privacidad de TOGO.</span>
        </label>
        <label className="flex" style={{ gap: 10, fontSize: 13, color: "#111827", lineHeight: 1.5, cursor: "pointer", alignItems: "flex-start", marginTop: 10 }}>
          <input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} style={{ marginTop: 3, width: 16, height: 16 }} />
          <span>Soy mayor de 18 años, o mi madre, padre o tutor/a me autorizó a usar la app y está de acuerdo con esto.</span>
        </label>
        <button
          type="button"
          disabled={!agree || !guardian || saving}
          onClick={async () => {
            setSaving(true);
            try {
              await acceptMyConsent(guardian);
              setConsent(null);
            } catch {
              toast.error("No se pudo guardar. Probá de nuevo.");
            } finally {
              setSaving(false);
            }
          }}
          style={{ width: "100%", height: 46, marginTop: 14, borderRadius: 12, border: 0, background: agree && guardian ? "#111827" : "#CBD5E1", color: "#FFF", fontSize: 14.5, fontWeight: 700, cursor: agree && guardian ? "pointer" : "default" }}
        >
          {saving ? "Guardando…" : "Acepto y entro"}
        </button>
      </div>
    </div>
  );
}
