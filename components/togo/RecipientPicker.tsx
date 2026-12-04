import { useMemo, useState } from "react";
import { Search, Users, X } from "@/components/togo/icons";

/**
 * "¿Para quién es esta sesión?" in a team session: everyone, or a subset picked by name or position
 * (e.g. only the forwards). Used by the PF to publish several routines for the same team.
 */

export type TeamPlayer = { id: string; name: string; position: string | null; division?: string | null };

export function RecipientButton({ players, selected, onClick }: { players: TeamPlayer[]; selected: string[] | null; onClick: () => void }) {
  const n = selected?.length ?? players.length;
  const all = !selected || selected.length === players.length;
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center whitespace-nowrap text-[11px] font-medium"
      style={{ gap: 5, backgroundColor: all ? "#F1F5F9" : "#E8F3FA", color: all ? "#374151" : "#0272B7", padding: "3px 8px", borderRadius: 6, border: "none", cursor: "pointer" }}
      title="Elegí qué jugadores ven esta sesión"
    >
      <Users size={12} />
      {all ? `Todo el equipo (${players.length})` : `${n} de ${players.length} jugadores`}
    </button>
  );
}

export function RecipientPicker({ players, selected, onClose, onApply, confirmLabel }: {
  players: TeamPlayer[];
  selected: string[] | null;
  onClose: () => void;
  onApply: (ids: string[] | null) => void;
  /** Button text for the picked count (e.g. "Guardar para 8 jugadores"); default "Listo". */
  confirmLabel?: (n: number) => string;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set(selected ?? players.map((p) => p.id)));
  const [q, setQ] = useState("");
  const [position, setPosition] = useState<string | null>(null);
  const [division, setDivision] = useState<string | null>(null);
  const divisions = useMemo(() => [...new Set(players.map((p) => p.division).filter((x): x is string => Boolean(x)))].sort(), [players]);
  const positions = useMemo(() => [...new Set(players.map((p) => p.position).filter((x): x is string => Boolean(x)))].sort(), [players]);
  const visible = players.filter(
    (p) => (!position || p.position === position) && (!division || p.division === division) && (!q.trim() || `${p.name} ${p.position ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const setVisible = (on: boolean) => setPicked((s) => { const n = new Set(s); visible.forEach((p) => (on ? n.add(p.id) : n.delete(p.id))); return n; });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(15,23,42,0.35)" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[calc(100dvh-32px)] flex-col overflow-hidden" style={{ width: 460, maxWidth: "100%", background: "#FFF", borderRadius: 16, boxShadow: "0 8px 32px rgba(0,0,0,0.12)" }}>
        <div className="flex items-center" style={{ padding: "16px 20px", borderBottom: "1px solid #E2E8F0" }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "#111827" }}>¿Para quién es esta sesión?</span>
            <span style={{ display: "block", fontSize: 12, color: "#94A3B8" }}>Solo la ven los jugadores que elijas.</span>
          </span>
          <button type="button" aria-label="Cerrar" onClick={onClose}><X size={18} color="#94A3B8" /></button>
        </div>
        <div style={{ padding: "12px 20px 0" }}>
          <div className="relative" style={{ marginBottom: 10 }}>
            <Search size={14} color="#94A3B8" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o puesto" style={{ width: "100%", height: 36, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 10px 0 32px", fontSize: 13, outline: "none" }} />
          </div>
          {divisions.length ? (
            <div className="flex" style={{ gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
              {[null, ...divisions].map((d) => (
                <button key={d ?? "todas"} type="button" onClick={() => setDivision(d)} style={{ height: 28, padding: "0 10px", borderRadius: 14, fontSize: 12, cursor: "pointer", border: `1px solid ${division === d ? "#0272B7" : "#E2E8F0"}`, background: division === d ? "#E8F3FA" : "#FFF", color: division === d ? "#0272B7" : "#475569" }}>
                  {d ? `División ${d}` : "Todas las divisiones"}
                </button>
              ))}
            </div>
          ) : null}
          {positions.length ? (
            <div className="flex" style={{ gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              {[null, ...positions].map((pos) => (
                <button key={pos ?? "todos"} type="button" onClick={() => setPosition(pos)} style={{ height: 28, padding: "0 10px", borderRadius: 14, fontSize: 12, cursor: "pointer", border: `1px solid ${position === pos ? "#0272B7" : "#E2E8F0"}`, background: position === pos ? "#E8F3FA" : "#FFF", color: position === pos ? "#0272B7" : "#475569" }}>
                  {pos ?? "Todos los puestos"}
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex items-center" style={{ gap: 12, fontSize: 12, paddingBottom: 8, borderBottom: "1px solid #F1F5F9" }}>
            <button type="button" onClick={() => setVisible(true)} style={{ color: "#0272B7", fontWeight: 600 }}>Marcar {position || division || q ? "estos" : "todos"}</button>
            <button type="button" onClick={() => setVisible(false)} style={{ color: "#64748B" }}>Desmarcar {position || division || q ? "estos" : "todos"}</button>
            <span style={{ flex: 1, textAlign: "right", color: "#94A3B8" }}>{picked.size} elegidos</span>
          </div>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "4px 20px 12px" }}>
          {visible.length === 0 ? (
            <p style={{ fontSize: 13, color: "#94A3B8", padding: "12px 0" }}>Nadie coincide.</p>
          ) : (
            visible.map((p) => (
              <label key={p.id} className="flex items-center" style={{ gap: 10, padding: "7px 0", fontSize: 13, color: "#111827", cursor: "pointer" }}>
                <input type="checkbox" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                <span style={{ flex: 1 }}>{p.name}</span>
                {p.division ? <span style={{ fontSize: 11, color: "#0272B7", background: "#E8F3FA", borderRadius: 6, padding: "2px 7px" }}>{p.division}</span> : null}
                {p.position ? <span style={{ fontSize: 11, color: "#64748B", background: "#F1F5F9", borderRadius: 6, padding: "2px 7px" }}>{p.position}</span> : null}
              </label>
            ))
          )}
        </div>
        <div className="flex justify-end" style={{ gap: 8, padding: "12px 20px", borderTop: "1px solid #E2E8F0" }}>
          <button type="button" onClick={onClose} style={{ height: 36, padding: "0 14px", borderRadius: 9, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 13, cursor: "pointer" }}>Cancelar</button>
          <button
            type="button"
            disabled={picked.size === 0}
            onClick={() => onApply(picked.size === players.length ? null : [...picked])}
            style={{ height: 36, padding: "0 16px", borderRadius: 9, border: 0, background: "#111827", color: "#FFF", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            {confirmLabel ? confirmLabel(picked.size) : "Listo"}
          </button>
        </div>
      </div>
    </div>
  );
}
