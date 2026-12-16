import { useEffect, useState } from "react";
import { Camera, CheckCircle2, ChevronLeft, ChevronRight, MessageSquare } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import { fetchAthleteSessionById } from "@/lib/athlete-sessions";
import { fetchCommentedSessions } from "@/lib/session-media";
import type { DaySession } from "@/components/togo/AthleteSessionCard";
import { SessionResultView } from "@/components/togo/SessionResultView";

type Member = { sessionId: string; name: string; status: DaySession["status"]; rpe: number | null; media: number; commented: boolean };

/**
 * A team session seen from the coach: who completed it (each athlete has their own copy) and, tapping one, what
 * that athlete logged: sets, RPE, comments, photos and videos. Fills its parent.
 */
export function TeamSessionResults({
  title,
  memberSessionIds,
  onClose,
}: {
  title: string;
  memberSessionIds: string[];
  onClose: () => void;
}) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [open, setOpen] = useState<{ session: DaySession & { date: string }; name: string } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const ids = memberSessionIds;
      const [{ data: rows }, { data: comps }, commented] = await Promise.all([
        supabase.from("athlete_sessions").select("id, status, athletes(full_name)").in("id", ids),
        supabase.from("session_completions").select("session_id, rpe").in("session_id", ids),
        fetchCommentedSessions(ids).catch(() => ({} as Record<string, { media: number }>)),
      ]);
      if (!alive) return;
      const rpe = new Map(((comps ?? []) as { session_id: string; rpe: number | null }[]).map((c) => [c.session_id, c.rpe]));
      const list = ((rows ?? []) as { id: string; status: DaySession["status"]; athletes: { full_name: string } | { full_name: string }[] | null }[]).map((r) => {
        const a = Array.isArray(r.athletes) ? r.athletes[0] : r.athletes;
        return {
          sessionId: r.id,
          name: a?.full_name ?? "Atleta",
          status: r.status,
          rpe: rpe.get(r.id) ?? null,
          media: commented[r.id]?.media ?? 0,
          commented: !!commented[r.id],
        };
      });
      // Who completed it first, then alphabetical.
      list.sort((x, y) => Number(y.status === "done") - Number(x.status === "done") || x.name.localeCompare(y.name, "es"));
      setMembers(list);
    })().catch(() => alive && setMembers([]));
    return () => { alive = false; };
  }, [memberSessionIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const openMember = async (m: Member) => {
    setOpening(m.sessionId);
    const s = await fetchAthleteSessionById(m.sessionId).catch(() => null);
    setOpening(null);
    if (s) setOpen({ session: s, name: m.name });
  };

  if (open) {
    return <SessionResultView session={open.session} athleteName={open.name} onBack={() => setOpen(null)} />;
  }

  const done = members?.filter((m) => m.status === "done").length ?? 0;
  const total = members?.length ?? 0;

  return (
    <div className="flex h-full flex-col" style={{ background: "#F8FAFC" }}>
      <div className="flex shrink-0 items-center" style={{ gap: 10, padding: "12px 16px", background: "#FFFFFF", borderBottom: "1px solid #E2E8F0" }}>
        <button type="button" aria-label="Volver" onClick={onClose} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}>
          <ChevronLeft size={22} color="#111827" />
        </button>
        <div className="flex flex-1 flex-col" style={{ minWidth: 0 }}>
          <span className="truncate" style={{ fontSize: 16, fontWeight: 600, color: "#111827" }}>{title}</span>
          <span style={{ fontSize: 12, color: "#64748B" }}>{members ? `Completaron ${done} de ${total}` : "Cargando…"}</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col overflow-y-auto" style={{ padding: 16, gap: 8, paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}>
        {members && total > 0 ? (
          <div style={{ height: 6, borderRadius: 3, background: "#E2E8F0", overflow: "hidden", marginBottom: 8 }}>
            <div style={{ width: `${Math.round((done / total) * 100)}%`, height: "100%", background: "#16A34A" }} />
          </div>
        ) : null}
        {members === null ? <div className="togo-spinner" style={{ alignSelf: "center", marginTop: 24 }} /> : null}
        {members?.length === 0 ? <p style={{ fontSize: 13, color: "#64748B" }}>Esta sesión no tiene atletas asignados.</p> : null}
        {members?.map((m) => (
          <button
            key={m.sessionId}
            type="button"
            onClick={() => void openMember(m)}
            className="flex items-center"
            style={{ gap: 10, width: "100%", textAlign: "left", background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "12px 14px", cursor: "pointer", opacity: opening && opening !== m.sessionId ? 0.6 : 1 }}
          >
            {m.status === "done" ? (
              <CheckCircle2 size={20} color="#16A34A" />
            ) : (
              <span style={{ width: 20, height: 20, borderRadius: "50%", border: "2px solid #CBD5E1", flexShrink: 0 }} />
            )}
            <span className="flex flex-1 flex-col" style={{ minWidth: 0 }}>
              <span className="truncate" style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>{m.name}</span>
              <span style={{ fontSize: 12, color: m.status === "done" ? "#16A34A" : "#94A3B8" }}>
                {m.status === "done" ? `La completó${m.rpe ? ` · RPE ${m.rpe}/10` : ""}` : m.status === "published" ? "Todavía no la hizo" : "Sin publicar"}
              </span>
            </span>
            {m.commented ? (
              <span className="flex items-center" style={{ gap: 3, background: "#EFF6FF", borderRadius: 999, padding: "2px 7px", fontSize: 11, fontWeight: 600, color: "#2563EB" }}>
                {m.media ? <Camera size={12} color="#2563EB" /> : <MessageSquare size={12} color="#2563EB" />}
                {m.media || null}
              </span>
            ) : null}
            {opening === m.sessionId ? <span className="togo-spinner" style={{ width: 16, height: 16 }} /> : <ChevronRight size={16} color="#CBD5E1" />}
          </button>
        ))}
      </div>
    </div>
  );
}
