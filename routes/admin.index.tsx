import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2, X } from "@/components/togo/icons";
import { Sidebar } from "@/components/togo/Sidebar";
import { supabase } from "@/lib/supabase";
import { EQUIPMENT_OPTIONS, LATERALITY_OPTIONS, MOVEMENT_PATTERNS } from "@/lib/exercise-data";
import {
  adminDeleteExercise,
  adminListCoaches,
  adminListExercises,
  adminSaveExercise,
  adminSetGrant,
  grantDiscount,
  grantIsFree,
  type AdminCoach,
  type AdminExercise,
  type AdminExerciseInput,
  type CoachGrant,
} from "@/lib/admin";

export const Route = createFileRoute("/admin/")({
  head: () => ({ meta: [{ title: "Admin · TOGO" }] }),
  component: AdminScreen,
});

const input = {
  width: "100%", height: 40, borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFFFFF",
  fontSize: 14, color: "#111827", padding: "0 12px", outline: "none",
} as const;
const label = { fontSize: 13, fontWeight: 500, color: "#374151" } as const;
const card = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 14 } as const;
const primaryBtn = {
  display: "inline-flex", alignItems: "center", gap: 8, height: 38, padding: "0 16px", borderRadius: 10, border: 0,
  background: "#0272B7", color: "#FFFFFF", fontSize: 13, fontWeight: 600, cursor: "pointer",
} as const;
const ghostBtn = {
  display: "inline-flex", alignItems: "center", gap: 6, height: 34, padding: "0 12px", borderRadius: 9,
  border: "1px solid #E2E8F0", background: "#FFFFFF", color: "#111827", fontSize: 12.5, fontWeight: 500, cursor: "pointer",
} as const;

async function token(): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Tu sesión venció. Volvé a ingresar.");
  return session.access_token;
}

const fmt = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("es-AR");

/** What a coach has today, in a few words. */
function planOf(c: AdminCoach): { text: string; color: string; bg: string } {
  if (c.isAdmin) return { text: "Admin · ilimitado", color: "#6D28D9", bg: "#F3E8FF" };
  if (grantIsFree(c.grant)) {
    return c.grant!.freeForever
      ? { text: "Gratis para siempre", color: "#15803D", bg: "#DCFCE7" }
      : { text: `Gratis hasta ${fmt(c.grant!.freeUntil!)}`, color: "#15803D", bg: "#DCFCE7" };
  }
  if (c.subscription === "active") return { text: "Pagando", color: "#0272B7", bg: "#E8F3FA" };
  if (c.subscription === "past_due") return { text: "Pago atrasado", color: "#B45309", bg: "#FEF3C7" };
  return { text: "Plan gratis (3 atletas)", color: "#64748B", bg: "#F1F5F9" };
}

function AdminScreen() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"coaches" | "exercises">("coaches");
  const [coaches, setCoaches] = useState<AdminCoach[] | null>(null);

  const loadCoaches = async () => {
    try {
      setCoaches(await adminListCoaches({ data: { accessToken: await token() } }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo cargar la lista de coaches");
      setCoaches([]);
    }
  };

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setAllowed(false); return; }
      const { data } = await supabase.from("profiles").select("is_admin").eq("id", session.user.id).maybeSingle();
      const ok = !!data?.is_admin;
      setAllowed(ok);
      if (ok) void loadCoaches();
    })();
  }, []);

  if (allowed === null) return null;

  return (
    <div className="flex" style={{ background: "#F8FAFC", minHeight: "100vh" }}>
      <Sidebar active="Admin" />
      <main style={{ flex: 1, minWidth: 0, padding: "32px 40px", maxWidth: 1200 }}>
        {!allowed ? (
          <p style={{ fontSize: 14, color: "#374151" }}>Esta sección es solo para administradores de TOGO.</p>
        ) : (
          <>
            <div className="flex items-center justify-between" style={{ marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 600, color: "#111827" }}>Administración</h1>
                <p style={{ fontSize: 13, color: "#64748B", marginTop: 4 }}>Acceso gratis, descuentos y bibliotecas de ejercicios.</p>
              </div>
              <Link to="/admin/videos" style={{ ...ghostBtn, textDecoration: "none" }}>Videos TOGO</Link>
            </div>

            <div className="flex" style={{ gap: 4, background: "#EEF2F6", borderRadius: 12, padding: 4, width: "fit-content", marginBottom: 20 }}>
              {([["coaches", "Coaches"], ["exercises", "Ejercicios"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setTab(k)}
                  style={{ height: 34, padding: "0 16px", borderRadius: 9, border: 0, cursor: "pointer", fontSize: 13, fontWeight: 600,
                    background: tab === k ? "#FFFFFF" : "transparent", color: tab === k ? "#111827" : "#64748B",
                    boxShadow: tab === k ? "0 1px 3px rgba(1,23,38,.08)" : "none" }}>
                  {l}
                </button>
              ))}
            </div>

            {tab === "coaches" ? <CoachesTab coaches={coaches} reload={loadCoaches} /> : <ExercisesTab coaches={coaches ?? []} />}
          </>
        )}
      </main>
    </div>
  );
}

/* ── Coaches: free access and discounts ── */

function CoachesTab({ coaches, reload }: { coaches: AdminCoach[] | null; reload: () => Promise<void> }) {
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<AdminCoach | null>(null);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (coaches ?? []).filter((c) => !t || c.name.toLowerCase().includes(t) || c.email.toLowerCase().includes(t));
  }, [coaches, q]);

  return (
    <>
      <div className="flex items-center" style={{ ...card, height: 42, padding: "0 14px", gap: 8, marginBottom: 14, maxWidth: 420 }}>
        <Search size={15} color="#94A3B8" />
        <input type="search" placeholder="Buscar coach por nombre o mail" aria-label="Buscar coach" value={q} onChange={(e) => setQ(e.target.value)}
          style={{ flex: 1, border: 0, outline: "none", fontSize: 13.5, background: "transparent", color: "#111827" }} />
      </div>

      {coaches === null ? <div className="togo-spinner" style={{ marginTop: 24 }} /> : null}
      {coaches && list.length === 0 ? <p style={{ fontSize: 13, color: "#64748B" }}>No hay coaches con ese nombre o mail.</p> : null}

      <div className="flex flex-col" style={{ gap: 8 }}>
        {list.map((c) => {
          const plan = planOf(c);
          const disc = grantDiscount(c.grant);
          return (
            <div key={c.id} className="flex items-center" style={{ ...card, padding: "12px 16px", gap: 14 }}>
              <div className="flex flex-col" style={{ flex: 1, minWidth: 0 }}>
                <span className="truncate" style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>{c.name}</span>
                <span className="truncate" style={{ fontSize: 12.5, color: "#64748B" }}>{c.email}</span>
              </div>
              <span style={{ fontSize: 12.5, color: "#374151", whiteSpace: "nowrap" }}>{c.athletes} {c.athletes === 1 ? "atleta" : "atletas"}</span>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: plan.color, background: plan.bg, borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>{plan.text}</span>
              {disc ? (
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "#B45309", background: "#FEF3C7", borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}>
                  {disc}% off{c.grant?.discountUntil ? ` hasta ${fmt(c.grant.discountUntil)}` : ""}
                </span>
              ) : null}
              <button type="button" style={ghostBtn} onClick={() => setEditing(c)} disabled={c.isAdmin} title={c.isAdmin ? "Los admins ya tienen acceso ilimitado" : undefined}>
                <Pencil size={13} /> Beneficios
              </button>
            </div>
          );
        })}
      </div>

      {editing ? <GrantModal coach={editing} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload(); }} /> : null}
    </>
  );
}

function GrantModal({ coach, onClose, onSaved }: { coach: AdminCoach; onClose: () => void; onSaved: () => Promise<void> }) {
  const g = coach.grant;
  const [access, setAccess] = useState<"normal" | "forever" | "until">(g?.freeForever ? "forever" : g?.freeUntil ? "until" : "normal");
  const [freeUntil, setFreeUntil] = useState(g?.freeUntil ?? "");
  const [discount, setDiscount] = useState(String(g?.discountPercent ?? 0));
  const [discountUntil, setDiscountUntil] = useState(g?.discountUntil ?? "");
  const [note, setNote] = useState(g?.note ?? "");
  const [busy, setBusy] = useState(false);

  const save = async (clear = false) => {
    const pct = Math.round(Number(discount) || 0);
    if (!clear && (pct < 0 || pct > 100)) { toast.error("El descuento va de 0 a 100%"); return; }
    if (!clear && access === "until" && !freeUntil) { toast.error("Elegí hasta qué fecha es gratis"); return; }
    const grant: CoachGrant | null = clear ? null : {
      freeForever: access === "forever",
      freeUntil: access === "until" ? freeUntil : null,
      discountPercent: pct,
      discountUntil: pct > 0 && discountUntil ? discountUntil : null,
      note: note.trim(),
    };
    setBusy(true);
    try {
      await adminSetGrant({ data: { accessToken: await token(), coachId: coach.id, grant } });
      toast.success(clear ? "Beneficios quitados" : "Beneficios guardados");
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  };

  const radio = (k: typeof access, text: string) => (
    <label className="flex items-center" style={{ gap: 8, fontSize: 13.5, color: "#111827", cursor: "pointer" }}>
      <input type="radio" name="access" checked={access === k} onChange={() => setAccess(k)} /> {text}
    </label>
  );

  return (
    <>
      <div role="presentation" onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 70 }} />
      <div role="dialog" aria-label={`Beneficios de ${coach.name}`} className="flex flex-col"
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 480, maxWidth: "calc(100vw - 32px)", maxHeight: "90vh", overflowY: "auto", background: "#FFFFFF", borderRadius: 16, padding: 24, zIndex: 71, gap: 18, boxShadow: "0 8px 32px rgba(0,0,0,.14)" }}>
        <div className="flex items-start justify-between" style={{ gap: 12 }}>
          <div className="flex flex-col" style={{ minWidth: 0 }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: "#111827" }}>{coach.name}</span>
            <span className="truncate" style={{ fontSize: 12.5, color: "#64748B" }}>{coach.email} · {coach.athletes} atletas</span>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><X size={18} color="#94A3B8" /></button>
        </div>

        <div className="flex flex-col" style={{ gap: 10 }}>
          <span style={label}>Acceso</span>
          {radio("normal", "Normal (paga según su plan)")}
          {radio("forever", "Gratis para siempre, sin límite de atletas")}
          {radio("until", "Gratis hasta una fecha")}
          {access === "until" ? (
            <input type="date" aria-label="Gratis hasta" value={freeUntil} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setFreeUntil(e.target.value)} style={{ ...input, maxWidth: 220, marginLeft: 24 }} />
          ) : null}
        </div>

        <div className="flex flex-col" style={{ gap: 8 }}>
          <span style={label}>Descuento en la suscripción</span>
          <div className="flex items-center" style={{ gap: 10, flexWrap: "wrap" }}>
            <div className="flex items-center" style={{ gap: 6 }}>
              <input type="number" min={0} max={100} aria-label="Porcentaje de descuento" value={discount} onChange={(e) => setDiscount(e.target.value)} style={{ ...input, width: 90 }} />
              <span style={{ fontSize: 14, color: "#374151" }}>%</span>
            </div>
            <span style={{ fontSize: 13, color: "#64748B" }}>hasta</span>
            <input type="date" aria-label="Descuento hasta" value={discountUntil} onChange={(e) => setDiscountUntil(e.target.value)} style={{ ...input, width: 180 }} />
          </div>
          <span style={{ fontSize: 12, color: "#64748B", lineHeight: 1.5 }}>
            Sin fecha, el descuento queda para siempre. Se aplica a los cobros en pesos por Mercado Pago, también a una suscripción que ya esté activa (desde el próximo cobro).
          </span>
        </div>

        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="grant-note">Nota interna (opcional)</label>
          <input id="grant-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej. Tester de diciembre, embajador del club…" style={input} />
        </div>

        <div className="flex items-center" style={{ gap: 10 }}>
          {coach.grant ? <button type="button" disabled={busy} onClick={() => void save(true)} style={{ ...ghostBtn, color: "#DC2626" }}>Quitar beneficios</button> : null}
          <span style={{ flex: 1 }} />
          <button type="button" onClick={onClose} style={ghostBtn}>Cancelar</button>
          <button type="button" disabled={busy} onClick={() => void save()} style={primaryBtn}>{busy ? "Guardando…" : "Guardar"}</button>
        </div>
      </div>
    </>
  );
}

/* ── Exercises: TOGO's public library or one coach's ── */

const EMPTY: AdminExerciseInput = { name: "", pattern: "", equipment: "Peso corporal", laterality: "Bilateral", description: "", videoUrl: "" };

function ExercisesTab({ coaches }: { coaches: AdminCoach[] }) {
  const [target, setTarget] = useState<string>("togo"); // "togo" or a coach id
  const [list, setList] = useState<AdminExercise[] | null>(null);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<AdminExercise | "new" | null>(null);
  const coachId = target === "togo" ? null : target;
  const targetName = coachId ? coaches.find((c) => c.id === coachId)?.name ?? "el coach" : "TOGO";

  const load = async () => {
    setList(null);
    try {
      setList(await adminListExercises({ data: { accessToken: await token(), coachId } }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron cargar los ejercicios");
      setList([]);
    }
  };
  useEffect(() => { void load(); }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = (list ?? []).filter((e) => !q.trim() || e.name.toLowerCase().includes(q.trim().toLowerCase()));

  const remove = async (e: AdminExercise) => {
    try {
      await adminDeleteExercise({ data: { accessToken: await token(), coachId, id: e.id } });
      toast.success("Ejercicio borrado");
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo borrar");
    }
  };

  return (
    <>
      <div className="flex items-end" style={{ gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
        <div className="flex flex-col" style={{ gap: 6, minWidth: 260 }}>
          <label style={label} htmlFor="ex-target">Biblioteca</label>
          <select id="ex-target" value={target} onChange={(e) => setTarget(e.target.value)} style={{ ...input, cursor: "pointer" }}>
            <option value="togo">Biblioteca pública de TOGO (todos los coaches)</option>
            {coaches.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.email}</option>)}
          </select>
        </div>
        <div className="flex items-center" style={{ ...card, height: 40, padding: "0 12px", gap: 8, flex: 1, minWidth: 200, maxWidth: 360 }}>
          <Search size={15} color="#94A3B8" />
          <input type="search" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" value={q} onChange={(e) => setQ(e.target.value)}
            style={{ flex: 1, border: 0, outline: "none", fontSize: 13.5, background: "transparent", color: "#111827" }} />
        </div>
        <span style={{ flex: 1 }} />
        <button type="button" style={primaryBtn} onClick={() => setEditing("new")}><Plus size={14} color="#FFFFFF" /> Agregar ejercicio</button>
      </div>

      <p style={{ fontSize: 12.5, color: "#64748B", marginBottom: 12 }}>
        {coachId ? `Lo que agregues acá aparece solo en la biblioteca de ${targetName}.` : "Lo que agregues acá lo ven todos los coaches en su biblioteca."}
        {list ? ` ${list.length} ${list.length === 1 ? "ejercicio" : "ejercicios"}.` : ""}
      </p>

      {list === null ? <div className="togo-spinner" style={{ marginTop: 24 }} /> : null}
      {list && shown.length === 0 ? <p style={{ fontSize: 13, color: "#64748B" }}>{q ? "Ningún ejercicio con ese nombre." : "Todavía no hay ejercicios en esta biblioteca."}</p> : null}

      <div className="flex flex-col" style={{ gap: 6 }}>
        {shown.slice(0, 300).map((e) => (
          <div key={e.id} className="flex items-center" style={{ ...card, padding: "10px 14px", gap: 12 }}>
            <div className="flex flex-col" style={{ flex: 1, minWidth: 0 }}>
              <span className="truncate" style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>{e.name}</span>
              <span className="truncate" style={{ fontSize: 12, color: "#64748B" }}>{[e.pattern, e.equipment, e.laterality].filter(Boolean).join(" · ") || "Sin datos"}{e.videoUrl ? " · con video" : ""}</span>
            </div>
            <button type="button" style={ghostBtn} onClick={() => setEditing(e)}><Pencil size={13} /> Editar</button>
            <button type="button" aria-label={`Borrar ${e.name}`} style={{ ...ghostBtn, color: "#DC2626" }} onClick={() => void remove(e)}><Trash2 size={13} /></button>
          </div>
        ))}
        {shown.length > 300 ? <p style={{ fontSize: 12.5, color: "#64748B" }}>Mostrando 300 de {shown.length}. Buscá por nombre para encontrar el resto.</p> : null}
      </div>

      {editing ? (
        <ExerciseModal
          initial={editing === "new" ? null : editing}
          where={targetName}
          onClose={() => setEditing(null)}
          onSave={async (ex) => {
            await adminSaveExercise({ data: { accessToken: await token(), coachId, id: editing === "new" ? null : editing.id, exercise: ex } });
            toast.success(editing === "new" ? `Agregado a la biblioteca de ${targetName}` : "Ejercicio guardado");
            setEditing(null);
            void load();
          }}
        />
      ) : null}
    </>
  );
}

function ExerciseModal({ initial, where, onClose, onSave }: {
  initial: AdminExercise | null;
  where: string;
  onClose: () => void;
  onSave: (e: AdminExerciseInput) => Promise<void>;
}) {
  const [ex, setEx] = useState<AdminExerciseInput>(initial ? { ...initial } : EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof AdminExerciseInput) => (e: { target: { value: string } }) => setEx((cur) => ({ ...cur, [k]: e.target.value }));

  const submit = async () => {
    if (!ex.name.trim()) { toast.error("Poné el nombre del ejercicio"); return; }
    setBusy(true);
    try { await onSave(ex); } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo guardar"); } finally { setBusy(false); }
  };

  return (
    <>
      <div role="presentation" onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 70 }} />
      <div role="dialog" aria-label="Ejercicio" className="flex flex-col"
        style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 540, maxWidth: "calc(100vw - 32px)", maxHeight: "90vh", overflowY: "auto", background: "#FFFFFF", borderRadius: 16, padding: 24, zIndex: 71, gap: 16, boxShadow: "0 8px 32px rgba(0,0,0,.14)" }}>
        <div className="flex items-start justify-between">
          <div className="flex flex-col">
            <span style={{ fontSize: 16, fontWeight: 600, color: "#111827" }}>{initial ? "Editar ejercicio" : "Agregar ejercicio"}</span>
            <span style={{ fontSize: 12.5, color: "#64748B" }}>Biblioteca de {where}</span>
          </div>
          <button type="button" aria-label="Cerrar" onClick={onClose} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><X size={18} color="#94A3B8" /></button>
        </div>
        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="ax-name">Nombre</label>
          <input id="ax-name" value={ex.name} onChange={set("name")} placeholder="Ej. Sentadilla búlgara con mancuernas" style={input} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="flex flex-col" style={{ gap: 6 }}>
            <label style={label} htmlFor="ax-pattern">Patrón de movimiento</label>
            <select id="ax-pattern" value={ex.pattern} onChange={set("pattern")} style={{ ...input, cursor: "pointer" }}>
              <option value="">Seleccionar…</option>
              {MOVEMENT_PATTERNS.filter((p) => p !== "Todos").map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="flex flex-col" style={{ gap: 6 }}>
            <label style={label} htmlFor="ax-eq">Equipamiento</label>
            <select id="ax-eq" value={ex.equipment} onChange={set("equipment")} style={{ ...input, cursor: "pointer" }}>
              {EQUIPMENT_OPTIONS.filter((e) => e !== "Todo").map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
        </div>
        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="ax-lat">Lateralidad</label>
          <select id="ax-lat" value={ex.laterality} onChange={set("laterality")} style={{ ...input, cursor: "pointer", maxWidth: 220 }}>
            {LATERALITY_OPTIONS.filter((l) => l !== "Todos").map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="ax-video">Link del video (YouTube, Vimeo o directo)</label>
          <input id="ax-video" value={ex.videoUrl} onChange={set("videoUrl")} placeholder="https://…" style={input} />
        </div>
        <div className="flex flex-col" style={{ gap: 6 }}>
          <label style={label} htmlFor="ax-desc">Descripción o indicaciones (opcional)</label>
          <textarea id="ax-desc" rows={3} value={ex.description} onChange={set("description")} style={{ ...input, height: "auto", padding: 10, resize: "vertical" }} />
        </div>
        <div className="flex items-center justify-end" style={{ gap: 10 }}>
          <button type="button" onClick={onClose} style={ghostBtn}>Cancelar</button>
          <button type="button" disabled={busy} onClick={() => void submit()} style={primaryBtn}>{busy ? "Guardando…" : "Guardar"}</button>
        </div>
      </div>
    </>
  );
}
