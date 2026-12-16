import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { LEGAL } from "@/lib/legal";
import { NativeBackButton } from "@/components/togo/NativeBackButton";

/**
 * Botón de arrepentimiento (Res. SCI 424/2020): anyone can revoke a purchase within 10 days without logging in.
 * The request goes out by mail with a trámite code; TOGO confirms the code within 24 h.
 */
export const Route = createFileRoute("/arrepentimiento")({
  head: () => ({
    meta: [
      { title: "Botón de arrepentimiento · TOGO" },
      { name: "description", content: "Revocá la contratación de un plan o la compra de un programa de TOGO dentro de los 10 días." },
    ],
  }),
  component: Arrepentimiento,
});

const label: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 600, color: "#111827", marginBottom: 6 };
const input: React.CSSProperties = { width: "100%", height: 44, borderRadius: 10, border: "1px solid #CBD5E1", padding: "0 12px", fontSize: 16, background: "#FFFFFF", color: "#111827" };

const newCode = () => `ARR-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

function Arrepentimiento() {
  const [f, setF] = useState({ name: "", email: "", what: "", date: "" });
  const [code, setCode] = useState<string | null>(null);
  const ok = f.name.trim() && /\S+@\S+\.\S+/.test(f.email) && f.what.trim();

  const send = () => {
    const c = newCode();
    setCode(c);
    const body = [
      "Solicito revocar la contratación (botón de arrepentimiento, art. 34 Ley 24.240).",
      "",
      `Código de trámite: ${c}`,
      `Nombre: ${f.name.trim()}`,
      `Mail de la cuenta: ${f.email.trim()}`,
      `Qué contraté: ${f.what.trim()}`,
      `Fecha de contratación: ${f.date || "-"}`,
    ].join("\n");
    window.location.href = `mailto:${LEGAL.email}?subject=${encodeURIComponent(`Arrepentimiento ${c}`)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <>
      <NativeBackButton history />
    <div style={{ minHeight: "100vh", background: "#F8FAFC" }}>
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "calc(40px + env(safe-area-inset-top)) 20px calc(80px + env(safe-area-inset-bottom))" }}>
        <Link to="/legal" style={{ fontSize: 13, color: "#0272B7", textDecoration: "none" }}>← Términos y Privacidad</Link>
        <h1 style={{ fontSize: 26, fontWeight: 600, color: "#111827", marginTop: 16 }}>Botón de arrepentimiento</h1>
        <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.7, marginTop: 8 }}>
          Si contrataste un plan de TOGO o compraste un programa en el marketplace hace <strong>10 días corridos o menos</strong>, podés revocar
          la compra sin dar explicaciones y sin costo. Te devolvemos el total por el mismo medio de pago. No hace falta que ingreses a tu cuenta.
        </p>

        {code ? (
          <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 20, marginTop: 20 }}>
            <div style={{ fontSize: 13, color: "#64748B" }}>Tu código de trámite</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: "#111827", marginTop: 4, letterSpacing: 0.5 }}>{code}</div>
            <p style={{ fontSize: 14, color: "#374151", lineHeight: 1.7, marginTop: 12 }}>
              Se abrió tu programa de mail con el pedido listo: <strong>enviálo</strong> para completar el trámite. Te confirmamos la recepción
              dentro de las 24 horas. Si no se abrió, mandá este código y tus datos a{" "}
              <a href={`mailto:${LEGAL.email}`} style={{ color: "#0272B7" }}>{LEGAL.email}</a>.
            </p>
          </div>
        ) : (
          <form
            onSubmit={(e) => { e.preventDefault(); if (ok) send(); }}
            style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 20, marginTop: 20, display: "grid", gap: 14 }}
          >
            <div>
              <label style={label} htmlFor="arr-name">Nombre y apellido</label>
              <input id="arr-name" style={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" />
            </div>
            <div>
              <label style={label} htmlFor="arr-email">Mail con el que contrataste</label>
              <input id="arr-email" type="email" style={input} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" />
            </div>
            <div>
              <label style={label} htmlFor="arr-what">Qué querés revocar</label>
              <input id="arr-what" style={input} placeholder="Ej.: plan Coach, programa «Fuerza 8 semanas»" value={f.what} onChange={(e) => setF({ ...f, what: e.target.value })} />
            </div>
            <div>
              <label style={label} htmlFor="arr-date">Fecha de contratación (opcional)</label>
              <input id="arr-date" type="date" style={input} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </div>
            <button type="submit" disabled={!ok} style={{ height: 48, borderRadius: 12, border: 0, background: ok ? "#111827" : "#CBD5E1", color: "#FFFFFF", fontSize: 15, fontWeight: 600, cursor: ok ? "pointer" : "default" }}>
              Solicitar arrepentimiento
            </button>
          </form>
        )}

        <p style={{ fontSize: 13, color: "#64748B", lineHeight: 1.6, marginTop: 16 }}>
          Si lo que querés es dejar de pagar un plan que ya usás, usá el <Link to="/baja" style={{ color: "#0272B7" }}>Botón de baja</Link>.
          Las cuotas de clubes y gimnasios se reclaman a la institución.
        </p>
      </div>
    </div>
    </>
  );
}
