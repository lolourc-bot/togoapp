import { LanguagePicker } from "@/components/togo/LanguagePicker";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LogOut } from "@/components/togo/icons";
import { PhoneFrame } from "@/components/togo/Entrenamiento";
import { CoachAppBottomNav } from "@/components/togo/CoachAppBottomNav";
import { supabase } from "@/lib/supabase";
import { MyNameEditor } from "@/components/togo/MyNameEditor";
import { deleteCurrentAccount } from "@/lib/account-deletion";
import { toast } from "sonner";
import { ScreenLoading } from "@/components/togo/ScreenLoading";

export const Route = createFileRoute("/coach-app/perfil")({
  head: () => ({ meta: [{ title: "Perfil · TOGO" }] }),
  component: CoachAppPerfil,
});

function CoachAppPerfil() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { navigate({ to: "/coach-app/ingresar" }); return; }
        setEmail(session.user.email ?? "");
        const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", session.user.id).maybeSingle();
        setFullName(profile?.full_name ?? "");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  };

  if (loading) return <ScreenLoading nav={<CoachAppBottomNav active="Perfil" />} />;

  return (
    <PhoneFrame>
      <div className="flex flex-1 flex-col" style={{ padding: 20 }}>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: "#111827", marginBottom: 20 }}>Perfil</h1>

        <div style={{ background: "#FFF", borderRadius: 14, border: "1px solid #E2E8F0", padding: 16, marginBottom: 16 }}>
          <span className="flex items-center justify-center" style={{ width: 56, height: 56, borderRadius: "50%", background: "#F1F5F9", fontSize: 18, fontWeight: 700, color: "#94A3B8", marginBottom: 12 }}>
            {fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?"}
          </span>
          <p style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{fullName || "Coach"}</p>
          <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 2, marginBottom: 14 }}>{email}</p>
          <MyNameEditor initial={fullName} onSaved={setFullName} />
        </div>

        <p style={{ fontSize: 12, color: "#94A3B8", marginBottom: 16 }}>
          Para facturación, marketplace y configuración avanzada, usá TOGO desde una computadora.
        </p>

        <LanguagePicker variant="full" className="mb-4" />

        <button
          type="button"
          onClick={() => navigate({ to: "/legal" })}
          className="flex items-center"
          style={{ gap: 10, height: 44, borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFF", color: "#374151", fontSize: 13, fontWeight: 600, cursor: "pointer", padding: "0 14px", marginBottom: 10 }}
        >
          Términos y privacidad
        </button>

        <button
          type="button"
          onClick={signOut}
          className="flex items-center justify-center"
          style={{ gap: 8, height: 44, borderRadius: 10, border: "1px solid #FEE2E2", background: "#FEF2F2", color: "#DC2626", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
        >
          <LogOut size={14} /> Cerrar sesión
        </button>

        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          style={{ marginTop: 18, background: "none", border: 0, color: "#94A3B8", fontSize: 12, textDecoration: "underline", cursor: "pointer" }}
        >
          Eliminar mi cuenta
        </button>
      </div>

      {confirmDelete ? (
        <div className="absolute inset-0 flex flex-col justify-end" style={{ background: "rgba(17,24,39,0.5)", zIndex: 200 }} onClick={() => !deleting && setConfirmDelete(false)}>
          <div style={{ background: "#FFF", borderRadius: "20px 20px 0 0", padding: "24px 20px calc(28px + env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 16, fontWeight: 600, color: "#111827", textAlign: "center" }}>¿Querés eliminar tu cuenta?</div>
            <div style={{ fontSize: 13, color: "#64748B", textAlign: "center", marginTop: 8 }}>
              Se borran tu cuenta, tus atletas, programas, equipos y mensajes, y se cancela tu suscripción a TOGO. No se puede deshacer.
            </div>
            <div className="flex flex-col" style={{ gap: 8, marginTop: 20 }}>
              <button type="button" disabled={deleting} onClick={() => setConfirmDelete(false)} style={{ height: 46, borderRadius: 12, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 14, fontWeight: 500, color: "#374151", cursor: "pointer" }}>Cancelar</button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setDeleting(true);
                  deleteCurrentAccount()
                    .then(() => navigate({ to: "/coach-app/ingresar" }))
                    .catch((e: Error) => { toast.error(e.message); setDeleting(false); });
                }}
                style={{ height: 46, borderRadius: 12, border: 0, background: "#EF4444", fontSize: 14, fontWeight: 600, color: "#FFF", cursor: "pointer", opacity: deleting ? 0.6 : 1 }}
              >
                {deleting ? "Eliminando…" : "Eliminar definitivamente"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <CoachAppBottomNav active="Perfil" />
    </PhoneFrame>
  );
}
