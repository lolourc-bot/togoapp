import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, LogOut, Plus, Settings } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import { addAnotherAccount, labelCurrentAccount, savedAccounts, signOutCurrent, switchAccount, type SavedAccount } from "@/lib/accounts";

/**
 * The profile button at the bottom of the side menu. Opens a menu, like Instagram's, with the accounts open on this
 * device to switch between them, "Agregar otra cuenta", settings and sign out.
 */
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "?";

export function AccountSwitcher({
  userId: givenUserId,
  name,
  subtitle,
  kind,
  onSettings,
}: {
  userId: string | null;
  name: string;
  subtitle: string;
  /** What this account is ("Coach", "Gimnasio"…), shown next to it in other accounts' menus. */
  kind: string;
  onSettings?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
  const [sessionUser, setSessionUser] = useState<string | null>(null);
  useEffect(() => { if (!givenUserId) void supabase.auth.getSession().then(({ data }) => setSessionUser(data.session?.user.id ?? null)); }, [givenUserId]);
  const userId = givenUserId ?? sessionUser;

  useEffect(() => {
    const refresh = () => setAccounts(savedAccounts());
    refresh();
    window.addEventListener("togo-accounts", refresh);
    return () => window.removeEventListener("togo-accounts", refresh);
  }, []);
  useEffect(() => { if (userId) labelCurrentAccount(userId, kind); }, [userId, kind]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !menuRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const others = accounts.filter((a) => a.userId !== userId);
  const go = async (id: string) => {
    setBusy(id);
    setErr(null);
    try { await switchAccount(id); } catch (e) { setErr(e instanceof Error ? e.message : "No se pudo cambiar de cuenta"); setBusy(null); }
  };

  const row: React.CSSProperties = { display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "8px 10px", border: 0, background: "none", borderRadius: 8, cursor: "pointer", textAlign: "left", fontSize: 13, color: "#111827" };
  const avatar = (n: string, size = 30, dark = false): React.ReactNode => (
    <span style={{ width: size, height: size, borderRadius: "50%", flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size < 32 ? 11 : 12, fontWeight: 600, background: dark ? "#011726" : "#E2E8F0", color: dark ? "#FFFFFF" : "#111827" }}>{initialsOf(n)}</span>
  );

  return (
    <div ref={ref} style={{ position: "relative" }}>
      {open && pos ? createPortal(
        // Drawn over the page (not inside the side menu, which would cut it).
        <div ref={menuRef} style={{ position: "fixed", left: pos.left, bottom: pos.bottom, width: 280, maxWidth: "calc(100vw - 16px)", background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, boxShadow: "0 12px 32px rgba(15,23,42,.14)", padding: 6, zIndex: 1000 }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", padding: "6px 10px 4px" }}>Cuentas</div>
          <div style={{ ...row, cursor: "default" }}>
            {avatar(name, 30, true)}
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
              <span style={{ display: "block", fontSize: 11, color: "#94A3B8" }}>{kind}</span>
            </span>
            <Check size={14} color="#0272B7" />
          </div>
          {others.map((a) => (
            <button key={a.userId} type="button" className="hover:bg-slate-50" style={row} disabled={!!busy} onClick={() => void go(a.userId)}>
              {avatar(a.name)}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
                <span style={{ display: "block", fontSize: 11, color: "#94A3B8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{busy === a.userId ? "Cambiando…" : a.kind || a.email}</span>
              </span>
            </button>
          ))}
          <button type="button" className="hover:bg-slate-50" style={{ ...row, color: "#0272B7", fontWeight: 600 }} onClick={addAnotherAccount}>
            <span style={{ width: 30, height: 30, borderRadius: "50%", border: "1px dashed #94A3B8", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Plus size={14} /></span>
            Agregar otra cuenta
          </button>
          {err ? <div style={{ fontSize: 12, color: "#B91C1C", padding: "4px 10px" }}>{err}</div> : null}
          <div style={{ borderTop: "1px solid #F1F5F9", margin: "4px 0" }} />
          {onSettings ? (
            <button type="button" className="hover:bg-slate-50" style={row} onClick={() => { setOpen(false); onSettings(); }}>
              <Settings size={15} color="#64748B" /> Configuración
            </button>
          ) : null}
          <button type="button" className="hover:bg-slate-50" style={{ ...row, color: "#B91C1C" }} onClick={() => void signOutCurrent()}>
            <LogOut size={15} color="#B91C1C" /> {others.length ? `Cerrar sesión de ${name.split(" ")[0]}` : "Cerrar sesión"}
          </button>
        </div>,
        document.body,
      ) : null}
      <button type="button" onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setPos({ left: Math.max(8, r.left), bottom: window.innerHeight - r.top + 8 });
        setOpen((v) => !v);
      }} aria-label="Cuenta y cambiar de cuenta" className="hover:bg-slate-50" style={{ ...row, padding: "8px 8px", borderRadius: 10 }}>
        {avatar(name, 34)}
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
          <span style={{ display: "block", fontSize: 11, color: "#94A3B8", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{others.length ? `${subtitle} · ${others.length + 1} cuentas` : subtitle}</span>
        </span>
      </button>
    </div>
  );
}
