import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Compass, UserCircle2, type LucideIcon } from "@/components/togo/icons";
import { Dumbbell } from "@/components/togo/icons/Dumbbell";
import { BrandLogo } from "@/components/togo/BrandLogo";
import { setUserContext } from "@/lib/user-context";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { isNativeApp } from "@/lib/native";
import { deleteCurrentAccount } from "@/lib/account-deletion";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/conectar")({
  head: () => ({ meta: [{ title: "Conectate · TOGO" }] }),
  component: ConectarPage,
});

function ConectarPage() {
  const [native, setNative] = useState(false);
  useEffect(() => setNative(isNativeApp()), []);
  // In the iPhone/Android app an athlete without a coach waits to be added: no marketplace there (store payment rules).
  return native ? <WaitingForCoach /> : <ConectarWeb />;
}

/**
 * Athlete account with no coach yet, inside the app: shows the email to give their coach, club or gym. When they
 * add it, "Ya me sumaron" links the account (claim_athlete_profile) and opens their training.
 */
function WaitingForCoach() {
  const navigate = useNavigate();
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"" | "check" | "delete">("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { navigate({ to: "/bienvenida", replace: true }); return; }
      setEmail(user.email ?? "");
    });
  }, [navigate]);

  const check = async () => {
    setBusy("check");
    try {
      await supabase.rpc("claim_athlete_profile");
      const { data: { user } } = await supabase.auth.getUser();
      const [{ count: athletes }, { count: members }] = await Promise.all([
        supabase.from("athletes").select("id", { count: "exact", head: true }).eq("auth_user_id", user?.id ?? ""),
        supabase.from("institution_members").select("id", { count: "exact", head: true }).eq("auth_user_id", user?.id ?? ""),
      ]);
      if ((athletes ?? 0) > 0) navigate({ to: "/hoy" });
      else if ((members ?? 0) > 0) navigate({ to: "/clases" });
      else toast(t("Todavía no te sumaron. Pasale tu mail a tu coach o a tu club y probá de nuevo."));
    } finally {
      setBusy("");
    }
  };

  const signOut = () => supabase.auth.signOut().finally(() => navigate({ to: "/bienvenida" }));

  const remove = async () => {
    setBusy("delete");
    try {
      await deleteCurrentAccount();
      navigate({ to: "/bienvenida" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("No pudimos eliminar tu cuenta."));
      setBusy("");
    }
  };

  return (
    <div className="flex flex-col" style={{ minHeight: "100vh", backgroundColor: "#F8FAFC", padding: "calc(env(safe-area-inset-top, 0px) + 32px) 20px calc(env(safe-area-inset-bottom, 0px) + 24px)" }}>
      <div className="flex items-center" style={{ gap: 10, marginBottom: 28 }}>
        <BrandLogo className="h-9 w-9" />
        <span style={{ fontSize: 18, fontWeight: 600, color: "#011726", letterSpacing: -0.5 }}>TOGO</span>
      </div>
      <h1 style={{ fontSize: 22, fontWeight: 600, color: "#011726", marginBottom: 8 }}>{t("Tu cuenta está lista")}</h1>
      <p style={{ fontSize: 14, color: "#6B7280", lineHeight: 1.5, marginBottom: 20 }}>
        {t("Para empezar a entrenar, pasale este mail a tu coach o a tu club. Cuando te sumen, tus entrenamientos aparecen acá.")}
      </p>
      <div style={{ background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 14, padding: 16, marginBottom: 20 }}>
        <span style={{ display: "block", fontSize: 12, color: "#6B7280", marginBottom: 4 }}>{t("Tu mail")}</span>
        <span style={{ display: "block", fontSize: 16, fontWeight: 600, color: "#011726", wordBreak: "break-all" }}>{email}</span>
      </div>
      <button
        type="button"
        onClick={check}
        disabled={busy !== ""}
        style={{ height: 48, borderRadius: 10, background: "#0272B7", color: "#FFF", fontSize: 15, fontWeight: 600, border: "none", cursor: "pointer", opacity: busy === "check" ? 0.7 : 1 }}
      >
        {busy === "check" ? t("Un momento…") : t("Ya me sumaron")}
      </button>
      <button type="button" onClick={signOut} style={{ marginTop: 12, height: 44, borderRadius: 10, background: "#FFF", border: "1px solid #E2E8F0", fontSize: 14, fontWeight: 600, color: "#011726", cursor: "pointer" }}>
        {t("Cerrar sesión")}
      </button>

      <div style={{ marginTop: "auto", paddingTop: 32, textAlign: "center" }}>
        {confirmDelete ? (
          <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 12, padding: 14, textAlign: "left" }}>
            <p style={{ fontSize: 13, color: "#991B1B", lineHeight: 1.5, marginBottom: 10 }}>{t("Se borra tu cuenta y no se puede deshacer.")}</p>
            <div className="flex" style={{ gap: 8 }}>
              <button type="button" onClick={() => setConfirmDelete(false)} style={{ flex: 1, height: 40, borderRadius: 8, background: "#FFF", border: "1px solid #E2E8F0", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{t("Cancelar")}</button>
              <button type="button" onClick={remove} disabled={busy !== ""} style={{ flex: 1, height: 40, borderRadius: 8, background: "#DC2626", color: "#FFF", border: "none", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                {busy === "delete" ? t("Un momento…") : t("Eliminar definitivamente")}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} style={{ background: "none", border: "none", fontSize: 13, color: "#94A3B8", cursor: "pointer" }}>
            {t("Eliminar mi cuenta")}
          </button>
        )}
      </div>
    </div>
  );
}

function ConectarWeb() {
  const navigate = useNavigate();

  const options: { icon: LucideIcon; title: string; desc: string; onClick: () => void }[] = [
    {
      icon: UserCircle2,
      title: "Tengo un entrenador personal",
      desc: "Ingresá con la cuenta que te dio tu coach.",
      onClick: () => navigate({ to: "/ingresar-atleta" }),
    },
    {
      icon: Dumbbell,
      title: "Soy socio de un gimnasio o club",
      desc: "Ingresá con la cuenta de tu institución.",
      onClick: () => navigate({ to: "/ingresar-socio" }),
    },
    {
      icon: Compass,
      title: "Todavía no tengo coach",
      desc: "Explorá la app y buscá un coach en el marketplace.",
      onClick: () => { setUserContext({ type: "explorer" }); navigate({ to: "/explorar" }); },
    },
  ];

  return (
    <div style={{ display: "flex", minHeight: "100vh", backgroundColor: "#F8FAFC", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ width: 440, padding: "48px 40px", backgroundColor: "#FFFFFF", borderRadius: 16, boxShadow: "0 20px 60px rgba(0,0,0,0.08)" }}>
        <div className="flex items-center" style={{ gap: 10, marginBottom: 24 }}>
          <BrandLogo className="h-9 w-9" />
          <span style={{ fontSize: 18, fontWeight: 800, color: "#111827", letterSpacing: -0.5 }}>TOGO</span>
        </div>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: "#111827", marginBottom: 4 }}>¿Cómo vas a usar TOGO?</h1>
        <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 28 }}>Elegí la opción que te describe mejor.</p>

        <div className="flex flex-col" style={{ gap: 10 }}>
          {options.map(({ icon: Icon, title, desc, onClick }) => (
            <button
              key={title}
              type="button"
              onClick={onClick}
              className="flex items-center hover:border-[#111827]"
              style={{ gap: 14, background: "#FFF", borderRadius: 14, border: "1px solid #E2E8F0", padding: 16, cursor: "pointer", textAlign: "left", transition: "border-color .15s" }}
            >
              <span className="flex items-center justify-center" style={{ width: 40, height: 40, borderRadius: "50%", background: "#F8FAFC", flexShrink: 0 }}>
                <Icon size={18} color="#374151" />
              </span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "#111827" }}>{title}</span>
                <span style={{ display: "block", fontSize: 12, color: "#94A3B8" }}>{desc}</span>
              </span>
              <ChevronRight size={14} color="#CBD5E1" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
