import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "@/components/togo/icons";
import { isNativeApp } from "@/lib/native";
import { useT } from "@/lib/i18n";

/**
 * Floating back arrow, only inside the iPhone/Android app (on the web the browser has its own back button).
 * By default it goes to the welcome screen (for the sign-in screens, reached from there). With `history`, it goes
 * back to wherever the person came from, or home if the screen was opened directly (from a notification or link).
 */
export function NativeBackButton({ history = false }: { history?: boolean } = {}) {
  const navigate = useNavigate();
  const { t } = useT();
  const [show, setShow] = useState(false);
  useEffect(() => setShow(isNativeApp()), []);
  if (!show) return null;
  return (
    <button
      type="button"
      onClick={() => {
        if (!history) navigate({ to: "/bienvenida" });
        else if (window.history.length > 1) window.history.back();
        else navigate({ to: "/" });
      }}
      aria-label={t("Volver")}
      className="flex items-center justify-center"
      style={{ position: "fixed", top: "calc(env(safe-area-inset-top, 0px) + 10px)", left: 12, zIndex: 50, width: 40, height: 40, borderRadius: "50%", background: "rgba(255,255,255,0.92)", border: "1px solid #E2E8F0", boxShadow: "0 2px 8px rgba(1,23,38,0.08)", cursor: "pointer" }}
    >
      <ChevronLeft size={20} color="#011726" />
    </button>
  );
}
