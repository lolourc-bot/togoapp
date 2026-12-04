import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, ChevronLeft, Mail, MessageCircle } from "@/components/togo/icons";
import { useUserContext } from "@/lib/user-context";
import { useAthleteAuth } from "@/hooks/useAthleteAuth";

export const Route = createFileRoute("/ayuda")({
  head: () => ({
    meta: [
      { title: "Ayuda y soporte · TOGO" },
      { name: "description", content: "Preguntas frecuentes y contacto con el soporte de TOGO." },
      { property: "og:title", content: "Ayuda y soporte · TOGO" },
      { property: "og:description", content: "Preguntas frecuentes y contacto con el soporte de TOGO." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Ayuda,
});

const SUPPORT_EMAIL = "togo.training@gmail.com";

type Faq = [string, string];

const COMMON: Faq[] = [
  ["¿Cómo cambio mi contraseña?", "Desde Perfil > Configuración > Cambiar contraseña. Si no te acordás de la actual, cerrá sesión y usá \"Olvidé mi contraseña\" en la pantalla de ingreso: te llega un mail para elegir una nueva."],
  ["¿Cómo elijo qué avisos recibo?", "En Perfil > Configuración > Notificaciones podés prender o apagar cada aviso por separado."],
  ["¿Quién ve mis datos?", "Solo tu entrenador o la institución con la que estás conectado. TOGO no vende tus datos. Podés pedir verlos, corregirlos o borrarlos escribiendo a soporte. El detalle está en Términos y privacidad."],
  ["¿Cómo elimino mi cuenta?", "Desde Perfil, con el botón \"Eliminar cuenta\" al final. Es permanente: se borran tus sesiones y tu historial."],
];

const COACHED: Faq[] = [
  ["¿Dónde veo lo que tengo que hacer hoy?", "En la pestaña Hoy aparece la sesión que te publicó tu entrenador. Si no hay nada, tu entrenador todavía no te cargó una sesión para ese día."],
  ["¿Cómo registro las series?", "Abrí la sesión y cargá repeticiones y kilos de cada serie, y tildala cuando la termines. Se guarda sola y tu entrenador lo ve."],
  ["¿Cómo cargo una sesión de campo (correr, bici, nado)?", "Al terminarla, cargá lo que hiciste realmente: distancia, tiempo, pulso y cómo te sentiste. Con eso se cierra la sesión."],
];

const GYM: Faq[] = [
  ["¿Cómo reservo una clase?", "En la pestaña Clases elegí el día y tocá la clase. Si está llena, podés anotarte en la lista de espera."],
  ["¿Cómo pago la cuota?", "El gimnasio te manda un link de Mercado Pago. Lo autorizás una vez y la cuota se debita cada mes. Si tenés un problema con un cobro, hablalo con el gimnasio."],
];

function Ayuda() {
  const navigate = useNavigate();
  const ctx = useUserContext();
  const { athlete } = useAthleteAuth();
  const [open, setOpen] = useState<string | null>(null);

  const faqs: Faq[] = [
    ...(athlete || ctx.type === "club_athlete" ? COACHED : []),
    ...(ctx.type === "gym_member" ? GYM : []),
    ...COMMON,
  ];

  return (
    <div className="flex min-h-screen items-center justify-center" style={{ backgroundColor: "#F1F5F9", padding: 24 }}>
      <div className="togo-phone-frame relative flex flex-col" style={{ width: 375, height: 812, backgroundColor: "#F8FAFC", borderRadius: 40, boxShadow: "0 20px 60px rgba(0,0,0,0.15)", overflow: "hidden" }}>
        <div className="flex items-center" style={{ padding: "44px 20px 16px", gap: 8 }}>
          <button aria-label="Volver" onClick={() => navigate({ to: "/perfil" })} style={{ background: "none", border: 0, cursor: "pointer", display: "flex" }}><ChevronLeft size={22} color="#111827" /></button>
          <span style={{ fontSize: 20, fontWeight: 800, color: "#111827" }}>Ayuda y soporte</span>
        </div>
        <div style={{ overflowY: "auto", flex: 1, paddingBottom: 24 }}>
          <div style={sectionTitle}>Preguntas frecuentes</div>
          <div style={card}>
            {faqs.map(([q, a], i) => {
              const isOpen = open === q;
              return (
                <div key={q} style={{ borderBottom: i < faqs.length - 1 ? "1px solid #F1F5F9" : "none" }}>
                  <button onClick={() => setOpen(isOpen ? null : q)} aria-expanded={isOpen} className="flex items-center" style={{ width: "100%", textAlign: "left", gap: 12, padding: "14px 16px", background: "none", border: 0, cursor: "pointer" }}>
                    <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: "#374151" }}>{q}</span>
                    <ChevronDown size={16} color="#94A3B8" style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform .2s", flexShrink: 0 }} />
                  </button>
                  {isOpen && <p style={{ margin: 0, padding: "0 16px 14px", fontSize: 12, lineHeight: 1.5, color: "#64748B" }}>{a}</p>}
                </div>
              );
            })}
          </div>

          <div style={sectionTitle}>¿Seguís con dudas?</div>
          <div style={{ ...card, padding: 16 }}>
            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "#64748B" }}>
              Si algo no funciona o tenés una consulta sobre tu cuenta, escribinos y te respondemos por mail.
              {athlete ? " Para dudas sobre tu plan de entrenamiento, hablá directamente con tu entrenador." : ""}
            </p>
            <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Ayuda con TOGO")}`} className="flex items-center justify-center" style={{ marginTop: 14, height: 44, gap: 8, borderRadius: 12, background: "#111827", color: "#FFF", fontSize: 14, fontWeight: 600, textDecoration: "none" }}>
              <Mail size={16} color="#FFF" />Escribir a soporte
            </a>
            {athlete && (
              <button onClick={() => navigate({ to: "/chat" })} className="flex items-center justify-center" style={{ marginTop: 8, width: "100%", height: 44, gap: 8, borderRadius: 12, background: "#FFF", border: "1px solid #E2E8F0", color: "#374151", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
                <MessageCircle size={16} color="#374151" />Escribirle a mi entrenador
              </button>
            )}
            <div style={{ marginTop: 12, fontSize: 11, color: "#94A3B8", textAlign: "center" }}>{SUPPORT_EMAIL}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

const sectionTitle: React.CSSProperties = { padding: "4px 20px 8px", fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", letterSpacing: 0.5 };
const card: React.CSSProperties = { background: "#FFF", borderRadius: 14, border: "1px solid #E2E8F0", margin: "0 16px 16px", overflow: "hidden" };
