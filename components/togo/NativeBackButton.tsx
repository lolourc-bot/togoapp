import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "@/components/togo/icons";
import { isNativeApp } from "@/lib/native";
import { useT } from "@/lib/i18n";

/**
 * Back arrow for the sign-in screens inside the iPhone/Android app, back to the welcome screen where the person
 * picks athlete, gym member or coach. On the web those screens are reached from the landing, so it doesn't show.
 */
export function NativeBackButton() {
  const navigate = useNavigate();
  const { t } = useT();
  const [show, setShow] = useState(false);
  useEffect(() => setShow(isNativeApp()), []);
  if (!show) return null;
  return (
    <button
      type="button"
      onClick={() => navigate({ to: "/bienvenida" })}
      aria-label={t("Volver")}
      className="flex items-center justify-center"
      style={{ position: "fixed", top: "calc(env(safe-area-inset-top, 0px) + 10px)", left: 12, zIndex: 50, width: 40, height: 40, borderRadius: "50%", background: "rgba(255,255,255,0.92)", border: "1px solid #E2E8F0", boxShadow: "0 2px 8px rgba(1,23,38,0.08)", cursor: "pointer" }}
    >
      <ChevronLeft size={20} color="#011726" />
    </button>
  );
}
