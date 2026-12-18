import { useEffect, useState } from "react";
import { useCoachKind } from "@/hooks/useCoachKind";
import { useNavigate } from "@tanstack/react-router";
import { BrandLogo } from "./BrandLogo";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/lib/supabase";
import { tierByKey } from "@/lib/billing-pricing";
import {
  Home, Users, BookOpen, ShoppingBag, MessageCircle,
  Activity, FlaskConical, Receipt, Settings, LogOut, ShieldCheck, type LucideIcon,
} from "@/components/togo/icons";

const navItems: { icon: LucideIcon; label: string; to: string }[] = [
  { icon: Home, label: "Inicio", to: "/" },
  { icon: Users, label: "Atletas", to: "/atletas" },
  { icon: Users, label: "Equipos", to: "/equipos" },
  { icon: BookOpen, label: "Biblioteca", to: "/biblioteca" },
  { icon: ShoppingBag, label: "Marketplace", to: "/marketplace-coach" },
  { icon: Receipt, label: "Facturación", to: "/facturacion" },
  { icon: MessageCircle, label: "Mensajes", to: "/mensajes" },
  { icon: Activity, label: "Bienestar", to: "/bienestar" },
  { icon: FlaskConical, label: "Lab", to: "/lab" },
];

/**
 * Real count of athlete messages the coach hasn't read yet (it used to be a fixed "2"). Refreshes when the tab
 * regains focus and every minute.
 */
function useUnreadMessages(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data } = await supabase.auth.getSession();
      const coachId = data.session?.user.id;
      if (!coachId) return;
      const { count: n } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("coach_id", coachId)
        .eq("sender", "athlete")
        .is("read_at", null);
      if (alive) setCount(n ?? 0);
    };
    load();
    const t = setInterval(load, 60_000);
    window.addEventListener("focus", load);
    window.addEventListener("togo:messages-read", load);
    return () => {
      window.removeEventListener("togo:messages-read", load);
      alive = false;
      clearInterval(t);
      window.removeEventListener("focus", load);
    };
  }, []);
  return count;
}

export function Sidebar({ active = "Inicio" }: { active?: string }) {
  const navigate = useNavigate();
  const { profile } = useProfile();
  const isAdmin = !!(profile as { is_admin?: boolean } | null)?.is_admin;
  // The account line under the name: the coach's real TOGO plan (profiles.plan was never kept in sync).
  const [planLabel, setPlanLabel] = useState<string | null>(null);
  useEffect(() => {
    if (!profile?.id) return;
    let cancelled = false;
    const today = new Date().toISOString().slice(0, 10);
    Promise.all([
      supabase.from("coach_subscriptions").select("status, selected_tier_key, tier_key").eq("coach_id", profile.id).maybeSingle(),
      supabase.from("coach_grants").select("free_forever, free_until").eq("coach_id", profile.id).maybeSingle(),
    ]).then(([{ data }, { data: grant }]) => {
        if (cancelled) return;
        if (isAdmin) { setPlanLabel("Admin · acceso ilimitado"); return; }
        if (grant && (grant.free_forever || (grant.free_until && grant.free_until >= today))) {
          setPlanLabel(grant.free_forever ? "Acceso gratis ilimitado" : `Acceso gratis hasta el ${new Date(grant.free_until + "T12:00:00").toLocaleDateString("es-AR")}`);
          return;
        }
        const t = data && data.status === "active" ? tierByKey((data.selected_tier_key ?? data.tier_key) as string) : null;
        setPlanLabel(t && t.maxAthletes ? `Plan hasta ${t.maxAthletes} atletas` : t ? "Plan más de 100 atletas" : "Plan gratis · hasta 3 atletas");
      });
    return () => { cancelled = true; };
  }, [profile?.id, isAdmin]);
  const unreadMessages = useUnreadMessages();
  // "Aire" finish for the coach web app (theme-brand.css), only while this menu is on screen.
  useEffect(() => {
    document.body.classList.add("togo-aire");
    return () => document.body.classList.remove("togo-aire");
  }, []);
  const { kind } = useCoachKind();
  // Gym/club coaches: no marketplace or billing (the institution handles that). Club: work by teams (Equipos first,
  // athletes reached from each team). The club's head coach doesn't plan sessions: no Lab / Biblioteca / Inicio.
  const pick = (labels: string[]) => labels.map((l) => navItems.find((n) => n.label === l)!).filter(Boolean);
  const items = [...(
    kind === "independent"
      ? navItems
      : kind === "gym"
        ? navItems.filter((n) => n.label !== "Marketplace" && n.label !== "Facturación")
        : kind === "club_pf"
          ? pick(["Inicio", "Equipos", "Atletas", "Biblioteca", "Mensajes", "Bienestar", "Lab"])
          : pick(["Equipos", "Mensajes", "Bienestar"]))];
  // TOGO admins: free access, discounts and the public exercise library.
  if (isAdmin) items.push({ icon: ShieldCheck, label: "Admin", to: "/admin" });
  const initials = profile?.full_name
    ? profile.full_name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()
    : "??";

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/ingresar" });
  };

  return (
    <aside className="flex w-[240px] shrink-0 flex-col border-r border-border bg-surface"
      style={{ height: "100vh", position: "sticky", top: 0, overflowY: "auto" }}>
      <div className="flex items-center gap-3 p-5">
        <BrandLogo className="h-8 w-8" />
        <span className="text-[1rem] font-bold text-foreground">TOGO</span>
      </div>

      <nav className="mt-8 flex flex-col gap-1 px-3">
        {items.map(({ icon: Icon, label, to }) => {
          const isActive = active === label;
          const badge = label === "Mensajes" && unreadMessages > 0 ? (unreadMessages > 99 ? "99+" : String(unreadMessages)) : null;
          return (
            <button key={label} type="button" onClick={() => navigate({ to: to as any })}
              className="flex h-10 items-center gap-3 rounded-sm px-3 text-left text-[0.875rem] transition-colors"
              style={isActive ? { backgroundColor: "#011726", color: "#FFFFFF", fontWeight: 600, boxShadow: "0 6px 16px rgba(1,23,38,.18)" } : undefined}>
              <Icon size={16} strokeWidth={2} className={isActive ? "" : "text-muted-foreground"} {...(isActive ? { color: "#5FC4F5" } : {})} />
              <span className={`flex-1 ${isActive ? "" : "text-muted-foreground"}`}>{label}</span>
              {badge && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none"
                  style={{ backgroundColor: "#DC2626", color: "#FFFFFF" }}>{badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center gap-3 border-t border-border p-4">
        <button
          type="button"
          onClick={() => navigate({ to: "/configuracion" })}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          aria-label="Ir a Configuración"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-border text-[0.75rem] font-semibold text-foreground">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.8125rem] font-medium text-foreground">
              {profile?.full_name ?? "Coach"}
            </p>
            <p className="truncate text-[0.6875rem] text-subtle">
              {planLabel ?? "Coach"}
            </p>
          </div>
        </button>
        <button type="button" onClick={handleSignOut} aria-label="Cerrar sesión">
          <LogOut size={16} className="text-subtle" />
        </button>
      </div>
    </aside>
  );
}
