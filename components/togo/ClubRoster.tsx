import { useEffect, useMemo, useState } from "react";
import { Select } from "@/components/togo/Dropdown";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Search, UserMinus, UserPlus, X } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import { inviteeName } from "@/lib/invitee-name";
import { sendInvite } from "@/lib/invite-email";
import { AvailabilityBadge } from "./AthleteInjuries";
import { fetchActiveInjuriesByAthlete, type Injury } from "@/lib/injuries";
import { createDivision, deleteDivision, fetchDivisions, renameDivision, type Division } from "@/lib/divisions";

/**
 * Club team → Plantel. The head coach adds players (new ones, or club players without a team), removes them and sets
 * their position; everyone else sees the roster read-only. Positions feed the PF's "who sees this routine" filter.
 */

type Player = { memberId: string; athleteId: string | null; name: string; email: string | null; position: string | null; divisionId: string | null };

const card: React.CSSProperties = { background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 12 };
const input: React.CSSProperties = { height: 36, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 10px", fontSize: 13, color: "#111827", background: "#FFF", outline: "none", width: "100%" };
const btn: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 14px", borderRadius: 9, fontSize: 13, fontWeight: 600, cursor: "pointer" };

async function fetchRoster(institutionTeamId: string): Promise<{ institutionId: string | null; players: Player[] }> {
  const { data: team } = await supabase.from("institution_teams").select("institution_id").eq("id", institutionTeamId).maybeSingle();
  const { data: members } = await supabase
    .from("institution_members")
    .select("*")
    .eq("team_id", institutionTeamId)
    .order("full_name");
  const rows = (members ?? []) as { id: string; full_name: string; email: string | null; position?: string | null; division_id?: string | null }[];
  const { data: athletes } = rows.length
    ? await supabase.from("athletes").select("id, institution_member_id").in("institution_member_id", rows.map((m) => m.id))
    : { data: [] as { id: string; institution_member_id: string }[] };
  const athleteOf = new Map(((athletes ?? []) as { id: string; institution_member_id: string }[]).map((a) => [a.institution_member_id, a.id]));
  return {
    institutionId: (team?.institution_id as string | undefined) ?? null,
    players: rows.map((m) => ({ memberId: m.id, athleteId: athleteOf.get(m.id) ?? null, name: m.full_name, email: m.email, position: m.position ?? null, divisionId: m.division_id ?? null })),
  };
}

export function ClubRoster({ institutionTeamId, canManage, onChanged }: { institutionTeamId: string; canManage: boolean; onChanged?: () => void }) {
  const [institutionId, setInstitutionId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [injuries, setInjuries] = useState<Map<string, Injury>>(new Map());
  const [adding, setAdding] = useState<"new" | "club" | null>(null);
  const [q, setQ] = useState("");
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [divFilter, setDivFilter] = useState<string | "all" | "none">("all");

  const load = async () => {
    fetchDivisions([institutionTeamId]).then(setDivisions);
    const r = await fetchRoster(institutionTeamId);
    setInstitutionId(r.institutionId);
    setPlayers(r.players);
    fetchActiveInjuriesByAthlete(r.players.map((p) => p.athleteId).filter((x): x is string => Boolean(x))).then(setInjuries);
  };
  useEffect(() => {
    load();
  }, [institutionTeamId]);

  const changed = () => {
    load();
    onChanged?.();
  };
  const positions = useMemo(() => [...new Set((players ?? []).map((p) => p.position).filter((x): x is string => Boolean(x)))].sort(), [players]);
  const list = (players ?? [])
    .filter((p) => divFilter === "all" || (divFilter === "none" ? !p.divisionId : p.divisionId === divFilter))
    .filter((p) => !q.trim() || `${p.name} ${p.position ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const divName = new Map(divisions.map((d) => [d.id, d.name]));

  const setDivision = (p: Player, divisionId: string | null) =>
    supabase
      .from("institution_members")
      .update({ division_id: divisionId })
      .eq("id", p.memberId)
      .then(({ error }) => {
        if (error) toast.error("No se pudo cambiar la división");
        else void load();
      });

  const setPosition = (p: Player, position: string) =>
    supabase
      .from("institution_members")
      .update({ position: position.trim() || null })
      .eq("id", p.memberId)
      .then(({ error }) => {
        if (error) toast.error("No se pudo guardar el puesto", { description: error.message });
        else void load();
      });

  const remove = (p: Player) =>
    supabase
      .from("institution_members")
      .update({ team_id: null })
      .eq("id", p.memberId)
      .then(({ error }) => {
        if (error) toast.error("No se pudo sacar del equipo");
        else {
          toast.success(`${p.name} salió del equipo`);
          changed();
        }
      });

  return (
    <div className="flex flex-col" style={{ gap: 12 }}>
      <div className="flex items-center" style={{ gap: 8 }}>
        <div className="relative" style={{ flex: 1, maxWidth: 320 }}>
          <Search size={14} color="#94A3B8" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o puesto" style={{ ...input, paddingLeft: 32 }} />
        </div>
        <div style={{ flex: 1 }} />
        {canManage ? (
          <>
            <button type="button" onClick={() => setAdding("club")} style={{ ...btn, border: "1px solid #E2E8F0", background: "#FFF", color: "#374151" }}>
              Sumar del club
            </button>
            <button type="button" onClick={() => setAdding("new")} style={{ ...btn, border: 0, background: "#111827", color: "#FFF" }}>
              <UserPlus size={14} /> Jugador nuevo
            </button>
          </>
        ) : null}
      </div>

      <DivisionsBar
        teamId={institutionTeamId}
        divisions={divisions}
        canManage={canManage}
        counts={new Map(divisions.map((d) => [d.id, (players ?? []).filter((p) => p.divisionId === d.id).length]))}
        unassigned={(players ?? []).filter((p) => !p.divisionId).length}
        filter={divFilter}
        onFilter={setDivFilter}
        onChanged={load}
      />

      <div style={{ ...card, overflow: "hidden" }}>
        <div className="grid" style={{ gridTemplateColumns: divisions.length ? "2fr 0.8fr 1.2fr 1fr 90px" : "2fr 1.2fr 1fr 90px", padding: "10px 16px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", fontSize: 11, fontWeight: 600, color: "#94A3B8" }}>
          <span>Jugador</span>
          {divisions.length ? <span>División</span> : null}
          <span>Puesto</span>
          <span>Estado</span>
          <span />
        </div>
        {!players ? (
          <div style={{ padding: 24, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando…</div>
        ) : list.length === 0 ? (
          <div style={{ padding: 24, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>
            {players.length === 0 ? "El equipo todavía no tiene jugadores." : "No hay jugadores con esa búsqueda."}
          </div>
        ) : (
          list.map((p, i) => (
            <div key={p.memberId} className="grid items-center" style={{ gridTemplateColumns: divisions.length ? "2fr 0.8fr 1.2fr 1fr 90px" : "2fr 1.2fr 1fr 90px", padding: "8px 16px", borderBottom: i < list.length - 1 ? "1px solid #F8FAFC" : "none", fontSize: 13 }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 600, color: "#111827" }}>{p.name}</span>
                {p.email ? <span style={{ display: "block", fontSize: 11, color: "#94A3B8" }}>{p.email}</span> : null}
              </span>
              {divisions.length ? (
                <span>
                  {canManage ? (
                    <Select
                      aria-label={`División de ${p.name}`}
                      value={p.divisionId ?? ""}
                      onChange={(e) => setDivision(p, e.target.value || null)}
                      style={{ ...input, height: 30, maxWidth: 110 }}
                    >
                      <option value="">—</option>
                      {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </Select>
                  ) : (
                    <span style={{ color: p.divisionId ? "#374151" : "#CBD5E1" }}>{p.divisionId ? divName.get(p.divisionId) : "—"}</span>
                  )}
                </span>
              ) : null}
              <span>
                {canManage ? (
                  <PositionInput value={p.position ?? ""} suggestions={positions} onCommit={(v) => v !== (p.position ?? "") && setPosition(p, v)} />
                ) : (
                  <span style={{ color: p.position ? "#374151" : "#CBD5E1" }}>{p.position ?? "—"}</span>
                )}
              </span>
              <span>{p.athleteId && injuries.get(p.athleteId) ? <AvailabilityBadge injury={injuries.get(p.athleteId)!} compact /> : <span style={{ fontSize: 11, color: "#16A34A" }}>Disponible</span>}</span>
              <span className="flex items-center justify-end" style={{ gap: 10 }}>
                {p.athleteId ? (
                  <Link to="/atletas/$athleteId" params={{ athleteId: p.athleteId }} style={{ fontSize: 12, color: "#0272B7" }}>
                    Ver
                  </Link>
                ) : null}
                {canManage ? (
                  <button type="button" aria-label={`Sacar a ${p.name} del equipo`} title="Sacar del equipo" onClick={() => remove(p)}>
                    <UserMinus size={15} color="#CBD5E1" />
                  </button>
                ) : null}
              </span>
            </div>
          ))
        )}
      </div>
      {canManage ? <p style={{ fontSize: 11, color: "#94A3B8" }}>Sacar a alguien del equipo no lo borra del club: queda disponible para sumarlo a otro equipo.</p> : null}

      {adding === "new" && institutionId ? (
        <NewPlayerModal
          positions={positions}
          divisions={divisions}
          onClose={() => setAdding(null)}
          onSave={async (v) => {
            const { error } = await supabase
              .from("institution_members")
              .insert({ institution_id: institutionId, team_id: institutionTeamId, full_name: inviteeName(v.email, v.name), email: v.email, position: v.position || null, division_id: v.divisionId });
            if (error) {
              toast.error("No se pudo agregar. Revisá que el mail no esté repetido.");
              return;
            }
            if (v.email) void sendInvite("player", v.email, institutionId).catch(() => false);
            toast.success(`${v.name} se sumó al equipo`);
            setAdding(null);
            changed();
          }}
        />
      ) : null}
      {adding === "club" && institutionId ? (
        <ClubPickerModal
          institutionId={institutionId}
          onClose={() => setAdding(null)}
          onPick={async (memberIds) => {
            const { error } = await supabase.from("institution_members").update({ team_id: institutionTeamId }).in("id", memberIds);
            if (error) {
              toast.error("No se pudieron sumar");
              return;
            }
            toast.success(memberIds.length === 1 ? "Jugador sumado al equipo" : `${memberIds.length} jugadores sumados`);
            setAdding(null);
            changed();
          }}
        />
      ) : null}
    </div>
  );
}

function PositionInput({ value, suggestions, onCommit }: { value: string; suggestions: string[]; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const id = useMemo(() => `pos-${Math.random().toString(36).slice(2)}`, []);
  return (
    <>
      <input
        value={v}
        list={id}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => onCommit(v)}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        placeholder="Agregar puesto"
        aria-label="Puesto"
        style={{ ...input, height: 30, maxWidth: 170 }}
      />
      <datalist id={id}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
    </>
  );
}

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(15,23,42,0.35)" }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[calc(100dvh-32px)] flex-col overflow-hidden" style={{ width: 460, maxWidth: "100%", background: "#FFF", borderRadius: 16, boxShadow: "0 8px 32px rgba(0,0,0,0.12)" }}>
        <div className="flex items-center" style={{ padding: "16px 20px", borderBottom: "1px solid #E2E8F0" }}>
          <span style={{ flex: 1, fontSize: 15, fontWeight: 700, color: "#111827" }}>{title}</span>
          <button type="button" aria-label="Cerrar" onClick={onClose}><X size={18} color="#94A3B8" /></button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px" }}>{children}</div>
        <div className="flex justify-end" style={{ gap: 8, padding: "12px 20px", borderTop: "1px solid #E2E8F0" }}>{footer}</div>
      </div>
    </div>
  );
}

function NewPlayerModal({ positions, divisions, onClose, onSave }: { positions: string[]; divisions: Division[]; onClose: () => void; onSave: (v: { name: string; email: string; position: string; divisionId: string | null }) => Promise<void> }) {
  const [divisionId, setDivisionId] = useState("");
  const [email, setEmail] = useState("");
  const [position, setPosition] = useState("");
  const [saving, setSaving] = useState(false);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  return (
    <Modal
      title="Jugador nuevo"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} style={{ ...btn, border: "1px solid #E2E8F0", background: "#FFF", color: "#374151" }}>Cancelar</button>
          <button
            type="button"
            disabled={!validEmail || saving}
            onClick={async () => {
              setSaving(true);
              await onSave({ name: "", email: email.trim().toLowerCase(), position: position.trim(), divisionId: divisionId || null });
              setSaving(false);
            }}
            style={{ ...btn, border: 0, background: "#111827", color: "#FFF" }}
          >
            {saving ? "Guardando…" : "Agregar al equipo"}
          </button>
        </>
      }
    >
      <label style={{ display: "block", fontSize: 12, color: "#374151", marginBottom: 12 }}>
        Email
        <input type="email" style={{ ...input, marginTop: 4 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@email.com" />
        <span style={{ display: "block", fontSize: 11, color: "#94A3B8", marginTop: 4 }}>Con este mail entra a la app y ve lo que le cargue el cuerpo técnico. Su nombre aparece cuando entra con su cuenta.</span>
      </label>
      <label style={{ display: "block", fontSize: 12, color: "#374151" }}>
        Puesto (opcional)
        <input style={{ ...input, marginTop: 4 }} value={position} onChange={(e) => setPosition(e.target.value)} list="new-player-positions" placeholder="Ej. Pilar, Wing, Arquero…" />
        <datalist id="new-player-positions">{positions.map((s) => <option key={s} value={s} />)}</datalist>
      </label>
      {divisions.length ? (
        <label style={{ display: "block", fontSize: 12, color: "#374151", marginTop: 12 }}>
          División (opcional)
          <Select style={{ ...input, marginTop: 4 }} value={divisionId} onChange={(e) => setDivisionId(e.target.value)}>
            <option value="">Sin división</option>
            {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </label>
      ) : null}
    </Modal>
  );
}

function ClubPickerModal({ institutionId, onClose, onPick }: { institutionId: string; onClose: () => void; onPick: (memberIds: string[]) => Promise<void> }) {
  const [free, setFree] = useState<{ id: string; full_name: string; email: string | null }[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    supabase
      .from("institution_members")
      .select("id, full_name, email")
      .eq("institution_id", institutionId)
      .is("team_id", null)
      .order("full_name")
      .then(({ data }) => setFree((data ?? []) as { id: string; full_name: string; email: string | null }[]));
  }, [institutionId]);
  const list = (free ?? []).filter((m) => !q.trim() || m.full_name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Modal
      title="Sumar jugadores del club"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} style={{ ...btn, border: "1px solid #E2E8F0", background: "#FFF", color: "#374151" }}>Cancelar</button>
          <button
            type="button"
            disabled={!selected.length || saving}
            onClick={async () => {
              setSaving(true);
              await onPick(selected);
              setSaving(false);
            }}
            style={{ ...btn, border: 0, background: "#111827", color: "#FFF" }}
          >
            {saving ? "Sumando…" : `Sumar${selected.length ? ` (${selected.length})` : ""}`}
          </button>
        </>
      }
    >
      <p style={{ fontSize: 12, color: "#64748B", marginBottom: 10 }}>Jugadores del club que todavía no están en ningún equipo.</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre" style={{ ...input, marginBottom: 10 }} />
      {!free ? (
        <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>
      ) : list.length === 0 ? (
        <p style={{ fontSize: 13, color: "#94A3B8" }}>{free.length === 0 ? "No hay jugadores sin equipo. Usá “Jugador nuevo” para dar de alta uno." : "Nadie coincide con la búsqueda."}</p>
      ) : (
        <div className="flex flex-col" style={{ gap: 4 }}>
          {list.map((m) => (
            <label key={m.id} className="flex items-center" style={{ gap: 10, padding: "6px 4px", fontSize: 13, color: "#111827", cursor: "pointer" }}>
              <input type="checkbox" checked={selected.includes(m.id)} onChange={() => setSelected((s) => (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]))} />
              <span style={{ flex: 1 }}>{m.full_name}</span>
              {m.email ? <span style={{ fontSize: 11, color: "#94A3B8" }}>{m.email}</span> : null}
            </label>
          ))}
        </div>
      )}
    </Modal>
  );
}

function DivisionsBar({ teamId, divisions, canManage, counts, unassigned, filter, onFilter, onChanged }: {
  teamId: string;
  divisions: Division[];
  canManage: boolean;
  counts: Map<string, number>;
  unassigned: number;
  filter: string;
  onFilter: (f: string) => void;
  onChanged: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Division | null>(null);
  if (!divisions.length && !canManage) return null;
  const chip = (key: string, label: string, n?: number) => (
    <button
      key={key}
      type="button"
      onClick={() => onFilter(key)}
      style={{ height: 30, padding: "0 12px", borderRadius: 15, fontSize: 12.5, cursor: "pointer", border: `1px solid ${filter === key ? "#0272B7" : "#E2E8F0"}`, background: filter === key ? "#E8F3FA" : "#FFF", color: filter === key ? "#0272B7" : "#374151" }}
    >
      {label}
      {n != null ? <span style={{ color: "#94A3B8", marginLeft: 5 }}>{n}</span> : null}
    </button>
  );
  const add = async () => {
    const v = name.trim();
    if (!v) return;
    try {
      await createDivision(teamId, v, divisions.length);
      setName("");
      setAdding(false);
      onChanged();
    } catch (e) {
      toast.error("No se pudo crear la división", { description: (e as { message?: string })?.message ?? "¿Ya existe una con ese nombre?" });
    }
  };
  return (
    <div className="flex items-center" style={{ gap: 6, flexWrap: "wrap" }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: "#64748B", marginRight: 2 }}>Divisiones</span>
      {divisions.length ? chip("all", "Todas") : null}
      {divisions.map((d) => (
        <span key={d.id} className="inline-flex items-center" style={{ gap: 2 }}>
          {chip(d.id, d.name, counts.get(d.id) ?? 0)}
          {canManage ? (
            <button type="button" aria-label={`Editar división ${d.name}`} onClick={() => setEditing(d)} style={{ fontSize: 11, color: "#94A3B8", padding: "0 4px" }}>✎</button>
          ) : null}
        </span>
      ))}
      {divisions.length && unassigned ? chip("none", "Sin división", unassigned) : null}
      {canManage ? (
        adding ? (
          <span className="inline-flex items-center" style={{ gap: 4 }}>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") add(); if (e.key === "Escape") setAdding(false); }}
              placeholder="Ej. A"
              style={{ ...input, height: 30, width: 90 }}
            />
            <button type="button" onClick={add} style={{ fontSize: 12, color: "#0272B7", fontWeight: 600 }}>Crear</button>
          </span>
        ) : (
          <button type="button" onClick={() => setAdding(true)} style={{ height: 30, padding: "0 10px", borderRadius: 15, fontSize: 12.5, border: "1px dashed #CBD5E1", background: "#FFF", color: "#475569", cursor: "pointer" }}>
            + División
          </button>
        )
      ) : null}
      {editing ? (
        <Modal
          title={`División ${editing.name}`}
          onClose={() => setEditing(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => deleteDivision(editing.id).then(() => { setEditing(null); onChanged(); }).catch(() => toast.error("No se pudo borrar"))}
                style={{ ...btn, border: "1px solid #FEE2E2", background: "#FFF", color: "#EF4444", marginRight: "auto" }}
              >
                Borrar división
              </button>
              <button
                type="button"
                onClick={() => {
                  const v = (document.getElementById("div-name") as HTMLInputElement | null)?.value ?? "";
                  if (!v.trim()) return;
                  renameDivision(editing.id, v).then(() => { setEditing(null); onChanged(); }).catch(() => toast.error("No se pudo renombrar"));
                }}
                style={{ ...btn, border: 0, background: "#111827", color: "#FFF" }}
              >
                Guardar
              </button>
            </>
          }
        >
          <label style={{ display: "block", fontSize: 12, color: "#374151" }}>
            Nombre
            <input id="div-name" defaultValue={editing.name} style={{ ...input, marginTop: 4 }} />
          </label>
          <p style={{ fontSize: 11.5, color: "#94A3B8", marginTop: 10 }}>Si la borrás, sus jugadores quedan en la categoría sin división; los partidos cargados no se pierden.</p>
        </Modal>
      ) : null}
    </div>
  );
}
