import { createFileRoute, Link } from "@tanstack/react-router";
import { LEGAL } from "@/lib/legal";
import { NativeBackButton } from "@/components/togo/NativeBackButton";

/** Botón de baja: how to cancel a TOGO subscription by the same means it was contracted (Ley 24.240 art. 10 ter). */
export const Route = createFileRoute("/baja")({
  head: () => ({
    meta: [
      { title: "Botón de baja · TOGO" },
      { name: "description", content: "Cómo dar de baja tu plan de TOGO." },
    ],
  }),
  component: Baja,
});

const card: React.CSSProperties = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 18, marginTop: 12 };
const t: React.CSSProperties = { fontSize: 15, fontWeight: 600, color: "#111827" };
const p: React.CSSProperties = { fontSize: 14, color: "#374151", lineHeight: 1.7, marginTop: 6 };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", height: 40, padding: "0 14px", borderRadius: 10, background: "#111827", color: "#FFFFFF", fontSize: 14, fontWeight: 600, textDecoration: "none", marginTop: 10 };

function Baja() {
  const mail = `mailto:${LEGAL.email}?subject=${encodeURIComponent("Baja de mi plan de TOGO")}&body=${encodeURIComponent("Quiero dar de baja mi plan de TOGO.\n\nMail de la cuenta: \nNombre del club, gimnasio o coach: ")}`;
  return (
    <>
      <NativeBackButton history />
    <div style={{ minHeight: "100vh", background: "#F8FAFC" }}>
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "calc(40px + env(safe-area-inset-top)) 20px calc(80px + env(safe-area-inset-bottom))" }}>
        <Link to="/legal" style={{ fontSize: 13, color: "#0272B7", textDecoration: "none" }}>← Términos y Privacidad</Link>
        <h1 style={{ fontSize: 26, fontWeight: 600, color: "#111827", marginTop: 16 }}>Botón de baja</h1>
        <p style={p}>
          Podés dar de baja tu plan cuando quieras, sin cargos. Se frenan los próximos cobros y conservás el acceso hasta el final del período
          que ya pagaste.
        </p>

        <div style={card}>
          <div style={t}>Soy coach</div>
          <p style={p}>Ingresá y andá a Configuración → Suscripción → Cancelar suscripción.</p>
          <Link to="/configuracion" search={{ tab: "Suscripción" } as never} style={btn}>Ir a mi plan</Link>
        </div>

        <div style={card}>
          <div style={t}>Soy un club o gimnasio</div>
          <p style={p}>Ingresá con la cuenta de administración y andá a Configuración → Suscripción → Cancelar suscripción.</p>
          <Link to="/institucion" style={btn}>Ir a la institución</Link>
        </div>

        <div style={card}>
          <div style={t}>No puedo ingresar</div>
          <p style={p}>Escribinos desde el mail de tu cuenta y la damos de baja nosotros. Te respondemos con la confirmación y un número de trámite.</p>
          <a href={mail} style={btn}>Pedir la baja por mail</a>
        </div>

        <p style={{ fontSize: 13, color: "#64748B", lineHeight: 1.6, marginTop: 16 }}>
          Si sos socio de un club o gimnasio, la baja de tu cuota la gestiona la institución. Si contrataste hace 10 días o menos, también
          podés usar el <Link to="/arrepentimiento" style={{ color: "#0272B7" }}>Botón de arrepentimiento</Link> y te devolvemos lo pagado.
        </p>
      </div>
    </div>
    </>
  );
}
