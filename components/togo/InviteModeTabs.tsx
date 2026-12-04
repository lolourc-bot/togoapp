import { useEffect, useState } from "react";
import { Copy, Share2 } from "@/components/togo/icons";
import { toast } from "sonner";
import { fetchMyCoachLinkCode } from "@/lib/inquiries";

export type InviteMode = "mail" | "codigo";

/** "Por mail" / "Por código" switch at the top of the coach's invite-athlete form. */
export function InviteModeTabs({ value, onChange }: { value: InviteMode; onChange: (m: InviteMode) => void }) {
  return (
    <div className="flex" style={{ background: "#F1F5F9", borderRadius: 10, padding: 3, gap: 2 }}>
      {([["mail", "Por mail"], ["codigo", "Por código"]] as const).map(([k, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          style={{ flex: 1, height: 32, borderRadius: 8, border: 0, fontSize: 13, fontWeight: 600, cursor: "pointer", background: value === k ? "#FFFFFF" : "transparent", color: value === k ? "#111827" : "#64748B", boxShadow: value === k ? "0 1px 2px rgba(0,0,0,0.06)" : "none" }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** The coach's link code: the athlete downloads the app, opens "Hoy" and types it to join. */
export function InviteByCode() {
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { fetchMyCoachLinkCode().then((c) => (c ? setCode(c) : setFailed(true))); }, []);

  const message = code ? `¡Hola! Te invito a entrenar conmigo en TOGO. Descargá la app, entrá a "Hoy" y poné mi código: ${code}` : "";
  const copy = () => {
    if (!code) return;
    navigator.clipboard?.writeText(code).catch(() => {});
    toast.success("Código copiado");
  };
  const share = async () => {
    if (!code) return;
    if (navigator.share) { await navigator.share({ text: message }).catch(() => {}); return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank", "noopener");
  };

  if (failed) return <p style={{ fontSize: 12, color: "#DC2626" }}>No se pudo cargar tu código. Probá de nuevo en un rato.</p>;

  return (
    <div className="flex flex-col" style={{ gap: 10 }}>
      <div className="flex items-center justify-center" style={{ height: 64, borderRadius: 12, background: "#F8FAFC", border: "1px dashed #CBD5E1", fontFamily: "ui-monospace, monospace", fontSize: 28, fontWeight: 800, letterSpacing: 8, color: "#111827" }}>
        {code ?? "······"}
      </div>
      <p style={{ fontSize: 12, color: "#64748B", lineHeight: 1.5 }}>
        Pasale este código a tu atleta: descarga la app, entra a <b>Hoy</b> y lo escribe. Queda vinculado con vos al instante, sin mail.
      </p>
      <div className="flex" style={{ gap: 8 }}>
        <button type="button" disabled={!code} onClick={copy} className="flex items-center justify-center" style={{ flex: 1, height: 40, gap: 6, borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFFFFF", fontSize: 13, fontWeight: 600, color: "#374151", cursor: "pointer" }}>
          <Copy size={14} color="#64748B" /> Copiar
        </button>
        <button type="button" disabled={!code} onClick={share} className="flex items-center justify-center" style={{ flex: 1, height: 40, gap: 6, borderRadius: 10, border: 0, background: "#111827", fontSize: 13, fontWeight: 700, color: "#FFFFFF", cursor: "pointer" }}>
          <Share2 size={14} color="#FFFFFF" /> Compartir
        </button>
      </div>
    </div>
  );
}
