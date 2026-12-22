import { useEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { CalendarPlus, Send, X } from "@/components/togo/icons";
import { useAuth } from "@/hooks/useAuth";
import { askToguito, type ToguitoMessage } from "@/lib/toguito";
import {
  askInstitutionToguito,
  expandWeekly,
  WEEKDAY_NAMES,
  type ClassProposal,
  type InstToguitoContext,
  type PracticeProposal,
} from "@/lib/toguito-institution";
import { fetchInstitutionAccessForUser, fetchMyInstitution } from "@/lib/institutions";
import { fetchInstitutionCoaches } from "@/lib/institution-coaches";
import { fetchInstitutionTeams } from "@/lib/institution-teams";
import { createInstitutionClasses } from "@/lib/institution-classes";
import { createInstitutionPractices } from "@/lib/institution-practices";
import { syncClassToGoogleCalendar, syncPracticeToGoogleCalendar } from "@/lib/google-calendar";

type Proposal = ClassProposal | PracticeProposal;
type ChatMessage = ToguitoMessage & { proposal?: Proposal; proposalState?: "pending" | "saving" | "created" | "cancelled" };

const GREETING: ToguitoMessage = {
  role: "assistant",
  content: "¡Hola! Soy Toguito 🐺 Preguntame lo que necesites sobre cómo usar TOGO, cobrarle a tus atletas o armar tus programas.",
};

const fmtDate = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}`;
};

/** Gym/club panel: who's using it, with which coaches/teams, and whether they may create classes. */
type InstitutionInfo = { id: string; ctx: InstToguitoContext };

function useInstitutionInfo(userId: string | undefined, active: boolean): InstitutionInfo | null {
  const [info, setInfo] = useState<InstitutionInfo | null>(null);
  useEffect(() => {
    if (!active || !userId) return;
    let alive = true;
    (async () => {
      const own = await fetchMyInstitution(userId);
      const access = own ? { institution: own, permission: "owner" as const } : await fetchInstitutionAccessForUser(userId);
      if (!access || !alive) return;
      const inst = access.institution;
      const [coaches, teams] = await Promise.all([
        fetchInstitutionCoaches(inst.id).catch(() => []),
        inst.mode === "club" ? fetchInstitutionTeams(inst.id).catch(() => []) : Promise.resolve([]),
      ]);
      if (!alive) return;
      setInfo({
        id: inst.id,
        ctx: {
          mode: inst.mode,
          institutionName: inst.name,
          canCreate: access.permission !== "reception",
          coaches: coaches.map((c) => ({ id: c.id, name: c.fullName })),
          teams: teams.map((t) => ({ id: t.id, name: t.name })),
        },
      });
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId, active]);
  return active ? info : null;
}

function proposalSummary(p: Proposal, ctx: InstToguitoContext): { title: string; lines: string[]; dates: string[] } {
  const dates = expandWeekly(p.startDate, p.weekdays, p.weeks);
  const days = p.weekdays.map((d) => WEEKDAY_NAMES[d]).join(", ");
  const span = dates.length ? `Del ${fmtDate(dates[0]!)} al ${fmtDate(dates[dates.length - 1]!)} (${p.weeks} ${p.weeks === 1 ? "semana" : "semanas"})` : "Sin fechas";
  if (p.kind === "classes") {
    const coach = ctx.coaches.find((c) => c.id === p.coachId)?.name;
    return {
      title: p.name,
      lines: [
        `${days} · ${p.start} · ${p.durationMinutes} min`,
        `${p.capacity} cupos${p.waitlistEnabled ? " · con lista de espera" : ""}`,
        ...(coach ? [`Entrenador: ${coach}`] : []),
        ...(p.room ? [`Sala: ${p.room}`] : []),
        span,
      ],
      dates,
    };
  }
  const team = ctx.teams.find((t) => t.id === p.teamId)?.name ?? "Equipo";
  return {
    title: p.name ? `${team} · ${p.name}` : `Práctica de ${team}`,
    lines: [`${days} · ${p.start} a ${p.end}`, ...(p.place ? [`Lugar: ${p.place}`] : []), span],
    dates,
  };
}

type FrameBox = { left: number; right: number; bottom: number };

/**
 * The athlete app is mobile-only: on those screens Toguito sits inside the phone frame (`.togo-phone-frame`).
 * It stays `position: fixed` and just lines up with the frame's box — rendering into the frame itself would clash
 * with React hydrating that tree.
 */
function usePhoneFrame(pathname: string): FrameBox | null {
  const [box, setBox] = useState<FrameBox | null>(null);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(".togo-phone-frame");
        if (!el) { setBox((b) => (b ? null : b)); return; }
        const r = el.getBoundingClientRect();
        const next = { left: r.left, right: window.innerWidth - r.right, bottom: Math.max(0, window.innerHeight - r.bottom) };
        setBox((b) => (b && b.left === next.left && b.right === next.right && b.bottom === next.bottom ? b : next));
      });
    };
    measure();
    const obs = new MutationObserver(measure);
    obs.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { cancelAnimationFrame(raf); obs.disconnect(); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [pathname]);
  return box;
}

export function ToguitoAssistant() {
  const { user } = useAuth();
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  const inInstitution = pathname.startsWith("/institucion");
  const institution = useInstitutionInfo(user?.id, inInstitution);
  const [open, setOpen] = useState(false);
  // Hidden at the screen edge (remembered on this device) so it doesn't cover buttons.
  const [minimized, setMinimizedState] = useState(() => { try { return localStorage.getItem("toguito_min") === "1"; } catch { return false; } });
  const setMinimized = (v: boolean) => { setMinimizedState(v); try { localStorage.setItem("toguito_min", v ? "1" : "0"); } catch { /* private mode */ } };
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const frame = usePhoneFrame(pathname);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, loading]);

  // Not on the "waiting for your coach" screen: there's nothing to ask about yet.
  if (!user || pathname === "/conectar") return null;

  const handleSend = () => {
    const text = input.trim();
    if (!text || loading) return;
    const next: ChatMessage[] = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);
    const plain = next.map(({ role, content }) => ({ role, content }));
    const request = institution
      ? askInstitutionToguito({ data: { messages: plain, context: institution.ctx } })
      : askToguito({ data: { messages: plain } });
    request
      .then((res) =>
        setMessages((prev) => [
          ...prev,
          "proposal" in res && res.proposal
            ? ({ role: "assistant", content: res.text, proposal: res.proposal as Proposal, proposalState: "pending" } satisfies ChatMessage)
            : ({ role: "assistant", content: res.text } satisfies ChatMessage),
        ]),
      )
      .catch(() =>
        setMessages((prev) => [...prev, { role: "assistant", content: "Tuve un problema para responder. Probá de nuevo." }]),
      )
      .finally(() => setLoading(false));
  };

  const setProposalState = (index: number, state: NonNullable<ChatMessage["proposalState"]>) =>
    setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, proposalState: state } : m)));

  const confirmProposal = async (index: number) => {
    const msg = messages[index];
    if (!msg?.proposal || !institution) return;
    const p = msg.proposal;
    const dates = expandWeekly(p.startDate, p.weekdays, p.weeks);
    if (!dates.length) return;
    setProposalState(index, "saving");
    try {
      if (p.kind === "classes") {
        const created = await createInstitutionClasses(
          institution.id,
          dates.map((date) => ({
            name: p.name, classType: p.classType, coachId: p.coachId, room: p.room, date, start: p.start,
            durationMinutes: p.durationMinutes, capacity: p.capacity, waitlistEnabled: p.waitlistEnabled, description: p.description,
          })),
        );
        created.forEach((c) => syncClassToGoogleCalendar({ data: { institutionId: institution.id, classId: c.id } }).catch(() => {}));
      } else {
        const created = await createInstitutionPractices(
          institution.id,
          dates.map((date) => ({ teamId: p.teamId, name: p.name, date, start: p.start, end: p.end, place: p.place, notes: p.notes })),
        );
        created.forEach((pr) => syncPracticeToGoogleCalendar({ data: { institutionId: institution.id, practiceId: pr.id } }).catch(() => {}));
      }
      setProposalState(index, "created");
      const noun = p.kind === "classes" ? (dates.length === 1 ? "clase" : "clases") : dates.length === 1 ? "práctica" : "prácticas";
      setMessages((prev) => [...prev, { role: "assistant", content: `¡Listo! Creé ${dates.length} ${noun}. Ya las ves en el calendario.` }]);
      window.dispatchEvent(new Event("togo:institution-changed"));
    } catch {
      setProposalState(index, "pending");
      setMessages((prev) => [...prev, { role: "assistant", content: "No pude crearlas. Revisá que tengas un plan activo y probá de nuevo." }]);
    }
  };

  const greeting = institution
    ? institution.ctx.mode === "gym"
      ? "¡Hola! Soy Toguito 🐺 Preguntame lo que necesites del gimnasio, o pedime algo como \"creame yoga los viernes a las 11 con 20 cupos\"."
      : "¡Hola! Soy Toguito 🐺 Preguntame lo que necesites del club, o pedime algo como \"práctica de la Sub-16 martes y jueves de 18 a 19:30\"."
    : GREETING.content;

  // Inside the phone frame: smaller bubble just above the bottom tab bar, and the chat fills the frame's width.
  const inFrame = !!frame;
  return (
    <>
      {open ? (
        <div
          className="flex flex-col"
          style={{
            position: "fixed",
            ...(frame ? { bottom: `calc(${frame.bottom + 144}px + max(env(safe-area-inset-bottom), 14px))`, left: frame.left + 12, right: frame.right + 12 } : { bottom: 92, right: 20, width: 360, maxWidth: "calc(100vw - 32px)" }),
            height: inFrame ? 440 : 480,
            maxHeight: "calc(100vh - 140px)",
            borderRadius: 16,
            backgroundColor: "#FFFFFF",
            boxShadow: "0 12px 40px rgba(0,0,0,0.18)",
            border: "1px solid #E2E8F0",
            overflow: "hidden",
            zIndex: 90,
          }}
        >
          <div
            className="flex items-center justify-between"
            style={{ padding: "14px 16px", borderBottom: "1px solid #F1F5F9", backgroundColor: "#111827" }}
          >
            <div className="flex items-center" style={{ gap: 10 }}>
              <div
                className="flex items-center justify-center"
                style={{ width: 28, height: 28, borderRadius: "50%", backgroundColor: "#FFFFFF", flexShrink: 0 }}
              >
                <img src="/toguito.png" alt="" width={22} height={22} style={{ objectFit: "contain" }} />
              </div>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#FFFFFF" }}>Toguito</span>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              onClick={() => setOpen(false)}
              style={{ color: "#CBD5E1", cursor: "pointer", background: "none", border: "none", display: "flex" }}
            >
              <X size={18} />
            </button>
          </div>

          <div ref={scrollRef} className="flex flex-col" style={{ flex: 1, overflowY: "auto", padding: 14, gap: 10 }}>
            {messages.map((m, i) => (
              <div key={i} className="flex flex-col" style={{ gap: 8, alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: m.proposal ? "100%" : "85%", width: m.proposal ? "100%" : undefined }}>
              <div
                style={{
                  alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: "85%",
                  backgroundColor: m.role === "user" ? "#111827" : "#F1F5F9",
                  color: m.role === "user" ? "#FFFFFF" : "#111827",
                  borderRadius: 12,
                  padding: "8px 12px",
                  fontSize: 13,
                  lineHeight: 1.4,
                  whiteSpace: "pre-wrap",
                }}
              >
                {i === 0 && m.role === "assistant" ? greeting : m.content}
              </div>
              {m.proposal && institution ? (() => {
                const sum = proposalSummary(m.proposal, institution.ctx);
                const state = m.proposalState ?? "pending";
                return (
                  <div style={{ border: "1px solid #E2E8F0", borderLeft: "3px solid #0272B7", borderRadius: 12, padding: 12, backgroundColor: "#FFFFFF" }}>
                    <div className="flex items-center" style={{ gap: 8, marginBottom: 6 }}>
                      <CalendarPlus size={15} color="#0272B7" />
                      <span style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{sum.title}</span>
                    </div>
                    {sum.lines.map((l) => (
                      <div key={l} style={{ fontSize: 12.5, color: "#475569", lineHeight: 1.5 }}>{l}</div>
                    ))}
                    <div style={{ fontSize: 12, color: "#94A3B8", marginTop: 4 }}>
                      Se van a crear {sum.dates.length} {m.proposal.kind === "classes" ? "clases" : "prácticas"}.
                    </div>
                    {state === "created" ? (
                      <div style={{ marginTop: 10, fontSize: 12.5, fontWeight: 600, color: "#16A34A" }}>✓ Creado</div>
                    ) : state === "cancelled" ? (
                      <div style={{ marginTop: 10, fontSize: 12.5, color: "#94A3B8" }}>Descartado</div>
                    ) : (
                      <div className="flex" style={{ gap: 8, marginTop: 10 }}>
                        <button
                          type="button"
                          onClick={() => confirmProposal(i)}
                          disabled={state === "saving" || sum.dates.length === 0}
                          style={{ flex: 1, height: 34, borderRadius: 8, border: "none", backgroundColor: "#0272B7", color: "#FFFFFF", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
                        >
                          {state === "saving" ? "Creando…" : "Confirmar"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setProposalState(i, "cancelled")}
                          disabled={state === "saving"}
                          style={{ height: 34, padding: "0 14px", borderRadius: 8, border: "1px solid #E2E8F0", backgroundColor: "#FFFFFF", color: "#374151", fontSize: 13, cursor: "pointer" }}
                        >
                          Descartar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })() : null}
              </div>
            ))}
            {loading ? (
              <div
                style={{
                  alignSelf: "flex-start",
                  backgroundColor: "#F1F5F9",
                  color: "#64748B",
                  borderRadius: 12,
                  padding: "8px 12px",
                  fontSize: 13,
                }}
              >
                Toguito está pensando...
              </div>
            ) : null}
          </div>

          <div className="flex items-center" style={{ gap: 8, padding: 12, borderTop: "1px solid #F1F5F9" }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSend();
              }}
              placeholder="Escribile a Toguito..."
              aria-label="Mensaje para Toguito"
              style={{
                flex: 1,
                height: 38,
                borderRadius: 10,
                border: "1px solid #E2E8F0",
                padding: "0 12px",
                fontSize: 13,
                outline: "none",
              }}
            />
            <button
              type="button"
              aria-label="Enviar"
              onClick={handleSend}
              disabled={loading || !input.trim()}
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                border: "none",
                backgroundColor: "#111827",
                cursor: loading || !input.trim() ? "not-allowed" : "pointer",
                opacity: loading || !input.trim() ? 0.5 : 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Send size={15} color="#FFFFFF" />
            </button>
          </div>
        </div>
      ) : null}

      {minimized && !open ? (
        // Tucked away at the right edge so it doesn't cover "Siguiente" or other buttons; a tap brings it back.
        <button
          type="button"
          aria-label="Mostrar a Toguito"
          onClick={() => setMinimized(false)}
          style={{
            position: "fixed",
            bottom: frame ? `calc(${frame.bottom + 90}px + max(env(safe-area-inset-bottom), 14px))` : 96,
            right: frame ? frame.right : 0,
            width: 26,
            height: 52,
            borderRadius: "12px 0 0 12px",
            border: "1px solid #E2E8F0",
            borderRight: "none",
            backgroundColor: "#FFFFFF",
            boxShadow: "0 4px 14px rgba(0,0,0,0.12)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 90,
            padding: 0,
          }}
        >
          <img src="/toguito.png" alt="" style={{ height: 26, width: "auto", objectFit: "contain" }} />
        </button>
      ) : (
        <div
          className="group/toguito"
          style={{
            position: "fixed",
            // Above the tab bar, which grows by the home-indicator inset on real iPhones (0 in the desktop mock-up).
            bottom: frame ? `calc(${frame.bottom + 76}px + max(env(safe-area-inset-bottom), 14px))` : 20,
            right: frame ? frame.right + 14 : 20,
            zIndex: 90,
          }}
        >
          <button
            type="button"
            aria-label="Abrir a Toguito"
            onClick={() => setOpen((v) => !v)}
            style={{
              width: inFrame ? 54 : 60,
              height: inFrame ? 54 : 60,
              borderRadius: "50%",
              border: "none",
              backgroundColor: "#FFFFFF",
              boxShadow: "0 6px 20px rgba(0,0,0,0.2)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 0,
            }}
          >
            <img src="/toguito.png" alt="Toguito" style={{ height: inFrame ? 38 : 42, width: "auto", objectFit: "contain" }} />
          </button>
          {!open ? (
            <button
              type="button"
              aria-label="Esconder a Toguito"
              title="Esconder"
              onClick={() => setMinimized(true)}
              className="opacity-100 md:opacity-0 md:group-hover/toguito:opacity-100"
              style={{ position: "absolute", top: -6, left: -6, width: 22, height: 22, borderRadius: "50%", border: "1px solid #E2E8F0", background: "#FFFFFF", color: "#64748B", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, boxShadow: "0 2px 6px rgba(0,0,0,0.12)" }}
            >
              <X size={12} />
            </button>
          ) : null}
        </div>
      )}
    </>
  );
}
