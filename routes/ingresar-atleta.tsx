import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { authErrorEs } from "@/lib/auth-errors";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import { isCoachOrInstitutionAccount } from "@/lib/native";
import { sendAthletePasswordReset, activateInvitedAccount } from "@/lib/athlete-invites";
import { useT } from "@/lib/i18n";
import { LanguagePicker } from "@/components/togo/LanguagePicker";
import { NativeBackButton } from "@/components/togo/NativeBackButton";

export const Route = createFileRoute("/ingresar-atleta")({
  component: AthleteLoginPage,
});

function AthleteLoginPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  // From the invitation email (?invitado=<mail>): start on "Crear cuenta" with their email filled in.
  useEffect(() => {
    const invited = new URLSearchParams(window.location.search).get("invitado");
    if (invited && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invited)) { setEmail(invited.trim().toLowerCase()); setMode("register"); }
  }, []);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [recovery, setRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [fullName, setFullName] = useState("");
  // Invited accounts are created by the invite email without a name: ask for it when setting the password.
  const [needsName, setNeedsName] = useState(false);

  // Lands here from a magic-link invite (already signed in) or a password-reset link.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      const hasName = !!(session?.user.user_metadata?.["full_name"] as string | undefined)?.trim();
      if (event === "PASSWORD_RECOVERY") {
        setNeedsName(!hasName);
        setRecovery(true);
        return;
      }
      if (event === "SIGNED_IN" && session) {
        // A coach or club/gym account signing in here goes to its own side of the app.
        if (isCoachOrInstitutionAccount(session.user.user_metadata)) { navigate({ to: "/" }); return; }
        // First time in from the coach's invite link: no name or password yet → finish the account first.
        if (!hasName) { setNeedsName(true); setRecovery(true); return; }
        await supabase.rpc("claim_athlete_profile");
        navigate({ to: "/hoy" });
      }
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  const handleSetNewPassword = async () => {
    setError("");
    setLoading(true);
    const { error } = await supabase.auth.updateUser(
      needsName ? { password: newPassword, data: { full_name: fullName.trim() } } : { password: newPassword },
    );
    setLoading(false);
    if (error) { setError(authErrorEs(error.message)); return; }
    await supabase.rpc("claim_athlete_profile");
    navigate({ to: "/hoy" });
  };

  const handleForgotPassword = async () => {
    setError("");
    setInfo("");
    if (!email.trim()) { setError(t("Ingresá tu email para recuperar tu contraseña")); return; }
    setLoading(true);
    try {
      await sendAthletePasswordReset(email);
      setInfo(t("Si ese email tiene una cuenta, te enviamos un link para restablecer tu contraseña."));
    } catch (e: any) {
      setError(e?.message ?? t("No se pudo enviar el email"));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    setError("");
    setInfo("");
    setLoading(true);
    if (mode === "login") {
      const { data: signedIn, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(authErrorEs(error.message));
      } else if (isCoachOrInstitutionAccount(signedIn.user?.user_metadata)) {
        navigate({ to: "/" });
      } else {
        await supabase.rpc("claim_athlete_profile");
        navigate({ to: "/hoy" });
      }
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName.trim() } } });
      // Supabase may answer an existing email with an error or with a user that has no identities.
      const alreadyExists = (error && /already registered|already exists/i.test(error.message)) || (!error && data.user && data.user.identities?.length === 0);
      if (alreadyExists) {
        // The coach's invite already created this account (no password, never used): finish it right here.
        try {
          const { activated } = await activateInvitedAccount({ data: { email, password, fullName } });
          if (!activated) {
            setError(t("Ese mail ya tiene una cuenta. Ingresá con tu contraseña o tocá \"¿Olvidaste tu contraseña?\"."));
            setMode("login");
          } else {
            const { error: loginErr } = await supabase.auth.signInWithPassword({ email, password });
            if (loginErr) { setError(authErrorEs(loginErr.message)); }
            else { await supabase.rpc("claim_athlete_profile"); navigate({ to: "/hoy" }); }
          }
        } catch (e) {
          setError((e as Error).message || t("No se pudo crear la cuenta"));
        }
      } else if (error) {
        setError(authErrorEs(error.message));
      } else if (!data.session) {
        setInfo(t("Revisá tu correo para confirmar tu cuenta antes de ingresar."));
      } else {
        await supabase.rpc("claim_athlete_profile");
        navigate({ to: "/hoy" });
      }
    }
    setLoading(false);
  };

  const inputStyle: React.CSSProperties = {
    width: "100%", height: 44, border: "1px solid #E5E7EB", borderRadius: 10,
    padding: "0 14px", fontSize: 14, outline: "none", boxSizing: "border-box",
  };
  const labelStyle: React.CSSProperties = {
    fontSize: 13, fontWeight: 500, color: "#374151", display: "block", marginBottom: 6,
  };

  if (recovery) {
    return (
      <div style={{ display: "flex", minHeight: "100vh", backgroundColor: "#F8FAFC", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 420, padding: "48px 40px", backgroundColor: "#FFFFFF", borderRadius: 16, boxShadow: "0 20px 60px rgba(0,0,0,0.08)" }}>
          <div style={{ fontSize: 24, fontWeight: 800, color: "#111827", letterSpacing: -0.5, marginBottom: 4 }}>TOGO</div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#111827", marginBottom: 4 }}>{needsName ? t("Activá tu cuenta") : t("Elegí una nueva contraseña")}</h1>
          <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 28 }}>{needsName ? t("Poné tu nombre y elegí una contraseña para entrar la próxima vez.") : t("Esto reemplaza tu contraseña anterior.")}</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {needsName ? (
              <div>
                <label style={labelStyle}>{t("Nombre y apellido")}</label>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} style={inputStyle} placeholder={t("Ej. Sofía Álvarez")} autoComplete="name" />
              </div>
            ) : null}
            <div>
              <label style={labelStyle}>{t("Nueva contraseña")}</label>
              <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={inputStyle} placeholder="••••••••" />
            </div>
            {error ? <p style={{ fontSize: 12, color: "#DC2626" }}>{error}</p> : null}
            <button
              onClick={handleSetNewPassword}
              disabled={loading || !newPassword.trim() || (needsName && !fullName.trim())}
              style={{ height: 44, borderRadius: 10, backgroundColor: "#111827", color: "#FFFFFF", fontSize: 14, fontWeight: 600, border: "none", cursor: "pointer", opacity: loading ? 0.7 : 1 }}
            >
              {loading ? t("Un momento…") : t("Guardar contraseña")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", minHeight: "100vh", backgroundColor: "#F8FAFC", alignItems: "center", justifyContent: "center" }}>
      <NativeBackButton />
      <div style={{ width: 420, padding: "48px 40px", backgroundColor: "#FFFFFF", borderRadius: 16, boxShadow: "0 20px 60px rgba(0,0,0,0.08)" }}>
        <div style={{ fontSize: 24, fontWeight: 800, color: "#111827", letterSpacing: -0.5, marginBottom: 4 }}>TOGO</div>
        <h1 style={{ fontSize: 20, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
          {mode === "login" ? t("Ingresá a tu cuenta") : t("Creá tu cuenta de atleta")}
        </h1>
        <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 28 }}>
          {mode === "login" ? t("Usá el email que te dio tu entrenador.") : t("Si tu coach o tu club ya te cargó, usá ese mismo mail.")}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {mode === "register" ? (
            <div>
              <label style={labelStyle}>{t("Nombre y apellido")}</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} style={inputStyle} placeholder={t("Ej. Sofía Álvarez")} autoComplete="name" />
            </div>
          ) : null}
          <div>
            <label style={labelStyle}>Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} placeholder={t("tu@email.com")} />
          </div>
          <div>
            <label style={labelStyle}>{t("Contraseña")}</label>
            <div style={{ position: "relative" }}>
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ ...inputStyle, paddingRight: 40 }}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t("Ocultar contraseña") : t("Mostrar contraseña")}
                style={{ position: "absolute", right: 10, top: 0, height: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }}
              >
                {showPassword ? <EyeOff size={16} color="#9CA3AF" /> : <Eye size={16} color="#9CA3AF" />}
              </button>
            </div>
            {mode === "login" ? (
              <span onClick={handleForgotPassword} style={{ fontSize: 12, color: "#6B7280", cursor: "pointer", marginTop: 8, display: "inline-block" }}>
                {t("¿Olvidaste tu contraseña?")}
              </span>
            ) : null}
          </div>

          {error ? <p style={{ fontSize: 12, color: "#DC2626" }}>{error}</p> : null}
          {info ? <p style={{ fontSize: 12, color: "#166534" }}>{info}</p> : null}

          {mode === "register" ? (
            <p style={{ fontSize: 11, color: "#9CA3AF", lineHeight: 1.5, margin: 0 }}>
              {t("Al crear tu cuenta aceptás los")} <a href="/legal" target="_blank" rel="noreferrer" style={{ color: "#6B7280", textDecoration: "underline" }}>{t("Términos y la Política de Privacidad")}</a> {t("de TOGO.")}
            </p>
          ) : null}

          <button
            onClick={handleSubmit}
            disabled={loading || !email.trim() || !password.trim() || (mode === "register" && !fullName.trim())}
            style={{ height: 44, borderRadius: 10, backgroundColor: "#111827", color: "#FFFFFF", fontSize: 14, fontWeight: 600, border: "none", cursor: "pointer", opacity: loading ? 0.7 : 1 }}
          >
            {loading ? t("Un momento…") : mode === "login" ? t("Ingresar") : t("Crear cuenta")}
          </button>

          <button
            type="button"
            onClick={() => { setMode((m) => (m === "login" ? "register" : "login")); setError(""); setInfo(""); }}
            style={{ fontSize: 13, color: "#6B7280", background: "none", border: "none", cursor: "pointer", textAlign: "center" }}
          >
            {mode === "login" ? t("¿No tenés cuenta? ") : t("¿Ya tenés cuenta? ")}
            <span style={{ color: "#111827", fontWeight: 600 }}>{mode === "login" ? t("Registrate gratis") : t("Ingresá")}</span>
          </button>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
            <LanguagePicker />
          </div>
        </div>
      </div>
    </div>
  );
}
