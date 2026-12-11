import { Link } from "@tanstack/react-router";
import { Users, Mic, User, Shield } from "@/components/togo/icons";
import { useCoachKind } from "@/hooks/useCoachKind";
import { msg, useT } from "@/lib/i18n";

export type CoachAppTab = "Atletas" | "Equipos" | "Toguito" | "Perfil";

// `label` identifies the tab; `text` is what shows (translated).
const TABS: { label: CoachAppTab; text: string; icon: typeof Users; to: string }[] = [
  { label: "Atletas", text: msg("Atletas"), icon: Users, to: "/coach-app" },
  { label: "Equipos", text: msg("Equipos"), icon: Shield, to: "/coach-app/equipos" },
  { label: "Toguito", text: "Toguito", icon: Mic, to: "/coach-app/toguito" },
  { label: "Perfil", text: msg("Perfil"), icon: User, to: "/coach-app/perfil" },
];

export function CoachAppBottomNav({ active }: { active: CoachAppTab }) {
  // Club coaches work by teams: Equipos first, no separate athletes tab.
  const { kind } = useCoachKind();
  const { t } = useT();
  // The club's head coach doesn't plan sessions, so no Toguito planner either.
  const tabs =
    kind === "club_coach"
      ? TABS.filter((t) => t.label !== "Atletas" && t.label !== "Toguito")
      : kind === "club_pf"
        ? TABS.filter((t) => t.label !== "Atletas")
        : TABS;
  return (
    <nav
      className="grid shrink-0 items-center"
      // Clear of the iPhone home indicator, same as the athlete tab bar.
      style={{ height: "calc(64px + max(env(safe-area-inset-bottom, 0px), 14px))", paddingBottom: "max(env(safe-area-inset-bottom, 0px), 14px)", backgroundColor: "#FFFFFF", borderTop: "1px solid #E2E8F0", gridTemplateColumns: `repeat(${tabs.length}, 1fr)`, zIndex: 100, position: "relative" }}
    >
      {tabs.map(({ label, text, icon: Icon, to }) => {
        const on = label === active;
        return (
          <Link key={label} to={to} aria-label={t(text)} aria-current={on ? "page" : undefined} className="flex flex-col items-center" style={{ gap: 3, padding: "8px 0" }}>
            <Icon size={22} color={on ? "#111827" : "#CBD5E1"} />
            <span style={{ fontSize: on ? 10 : 9, fontWeight: on ? 600 : 500, color: on ? "#111827" : "#94A3B8" }}>{t(text)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
