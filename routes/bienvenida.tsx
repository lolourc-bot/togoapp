import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Dumbbell, User, UserCircle2, type LucideIcon } from "@/components/togo/icons";
import { BrandLogo } from "@/components/togo/BrandLogo";
import { LanguagePicker } from "@/components/togo/LanguagePicker";
import { msg, useT } from "@/lib/i18n";

/**
 * First screen of the iPhone/Android app when nobody is signed in: each kind of person goes to their own sign-in.
 * Athletes and gym members only join by invitation, so their screens are for signing in (or activating the
 * invited account); coaches can also create an account there.
 */
export const Route = createFileRoute("/bienvenida")({
  head: () => ({ meta: [{ title: "TOGO" }] }),
  component: BienvenidaPage,
});

const OPTIONS: { icon: LucideIcon; title: string; desc: string; to: "/ingresar-atleta" | "/ingresar-socio" | "/coach-app/ingresar" }[] = [
  { icon: UserCircle2, title: msg("Soy atleta"), desc: msg("Entrá o creá tu cuenta gratis. Si tu coach o tu club ya te cargó, usá ese mismo mail."), to: "/ingresar-atleta" },
  { icon: Dumbbell, title: msg("Soy socio de un gimnasio"), desc: msg("Reservá tus clases con el mail que le diste a tu gimnasio."), to: "/ingresar-socio" },
  { icon: User, title: msg("Soy coach"), desc: msg("Planificá y seguí a tus atletas. Si no tenés cuenta, la creás gratis."), to: "/coach-app/ingresar" },
];

function BienvenidaPage() {
  const navigate = useNavigate();
  const { t } = useT();
  return (
    <div className="flex flex-col" style={{ minHeight: "100vh", backgroundColor: "#F8FAFC" }}>
      {/* Same photo header as the coach sign-in, fading into the options */}
      <div className="relative shrink-0 overflow-hidden" style={{ height: 300 }}>
        <img src="/login-athlete.jpg" alt="" className="absolute inset-0 h-full w-full object-cover object-[62%_30%]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(1,23,38,0.55)_0%,rgba(1,23,38,0.25)_45%,rgba(248,250,252,0)_62%,#F8FAFC_100%)]" />
        <div className="relative flex items-center" style={{ gap: 10, padding: "calc(env(safe-area-inset-top, 0px) + 20px) 24px 0" }}>
          <BrandLogo className="h-9 w-9" />
          <span className="text-white" style={{ fontSize: 18, fontWeight: 600, letterSpacing: -0.5 }}>TOGO</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col" style={{ padding: "0 20px calc(env(safe-area-inset-bottom, 0px) + 24px)" }}>
        <h1 style={{ fontSize: 22, fontWeight: 600, color: "#011726", marginBottom: 4 }}>{t("¿Cómo vas a usar TOGO?")}</h1>
        <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 20 }}>{t("Elegí la opción que te describe mejor.")}</p>

        <div className="flex flex-col" style={{ gap: 10 }}>
          {OPTIONS.map(({ icon: Icon, title, desc, to }) => (
            <button
              key={to}
              type="button"
              onClick={() => navigate({ to })}
              className="flex items-center"
              style={{ gap: 14, background: "#FFF", borderRadius: 14, border: "1px solid #E2E8F0", padding: 16, cursor: "pointer", textAlign: "left" }}
            >
              <span className="flex items-center justify-center" style={{ width: 42, height: 42, borderRadius: "50%", background: "#E8F3FA", flexShrink: 0 }}>
                <Icon size={20} color="#0272B7" />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 600, color: "#011726" }}>{t(title)}</span>
                <span style={{ display: "block", fontSize: 12, color: "#6B7280", marginTop: 2, lineHeight: 1.4 }}>{t(desc)}</span>
              </span>
              <ChevronRight size={16} color="#CBD5E1" />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => navigate({ to: "/ingresar" })}
          style={{ marginTop: 18, background: "none", border: "none", fontSize: 13, color: "#6B7280", cursor: "pointer" }}
        >
          {t("¿Administrás un club o gimnasio?")} <span style={{ color: "#011726", fontWeight: 600 }}>{t("Ingresá acá")}</span>
        </button>

        <div style={{ display: "flex", justifyContent: "center", marginTop: "auto", paddingTop: 24 }}>
          <LanguagePicker />
        </div>
      </div>
    </div>
  );
}
