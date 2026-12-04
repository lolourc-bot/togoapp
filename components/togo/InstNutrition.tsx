import { useEffect, useState } from "react";
import { X } from "@/components/togo/icons";
import { supabase } from "@/lib/supabase";
import { Av, Header, SearchBox } from "./InstScreens";
import { NutritionView } from "./NutritionView";
import { delta, fetchLatestMeasurements, fmtNum, type Measurement } from "@/lib/nutrition";

/** Club → Nutrición: every player with their latest measurement; open one to see / load its evolution and guidelines. */
type Row = { athleteId: string; name: string; team: string | null; last: Measurement | null; prev: Measurement | null; count: number };

const fmtDay = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}/${y?.slice(2)}`;
};

export function InstNutritionPanel({ institutionId, canManage, staffBar }: { institutionId: string; canManage: boolean; staffBar?: React.ReactNode }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Row | null>(null);

  const load = async () => {
    const [{ data: athletes }, { data: members }, { data: teams }, latest] = await Promise.all([
      supabase.from("athletes").select("id, full_name, institution_member_id").eq("institution_id", institutionId),
      supabase.from("institution_members").select("id, team_id").eq("institution_id", institutionId),
      supabase.from("institution_teams").select("id, name").eq("institution_id", institutionId),
      fetchLatestMeasurements(institutionId),
    ]);
    const teamName = new Map(((teams ?? []) as { id: string; name: string }[]).map((t) => [t.id, t.name]));
    const teamOf = new Map(((members ?? []) as { id: string; team_id: string | null }[]).map((m) => [m.id, m.team_id]));
    setRows(
      ((athletes ?? []) as { id: string; full_name: string; institution_member_id: string | null }[])
        .map((a) => {
          const l = latest.get(a.id);
          const t = a.institution_member_id ? teamOf.get(a.institution_member_id) : null;
          return { athleteId: a.id, name: a.full_name, team: t ? (teamName.get(t) ?? null) : null, last: l?.last ?? null, prev: l?.prev ?? null, count: l?.count ?? 0 };
        })
        // Players with measurements first (what the nutritionist follows), then the rest; each group by name.
        .sort((x, y) => Number(y.count > 0) - Number(x.count > 0) || x.name.localeCompare(y.name)),
    );
  };
  useEffect(() => {
    load();
  }, [institutionId]);

  const list = (rows ?? []).filter((r) => !q.trim() || `${r.name} ${r.team ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  const measured = (rows ?? []).filter((r) => r.last).length;

  return (
    <div>
      <Header title="Nutrición" count={`${measured}/${rows?.length ?? 0} con mediciones`}>
        <SearchBox q={q} setQ={setQ} />
      </Header>
      {staffBar}
      <div style={{ margin: "0 32px 32px", background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 14, overflow: "hidden" }}>
        <div className="grid" style={{ gridTemplateColumns: "2fr 1fr 1fr 1fr", padding: "10px 20px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", fontSize: 11, fontWeight: 600, color: "#94A3B8" }}>
          <span>Jugador</span>
          <span style={{ textAlign: "right" }}>Peso</span>
          <span style={{ textAlign: "right" }}>% grasa</span>
          <span style={{ textAlign: "right" }}>Última medición</span>
        </div>
        {!rows ? (
          <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando…</div>
        ) : list.length === 0 ? (
          <div style={{ padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>No hay jugadores.</div>
        ) : (
          list.map((r, i) => {
            const dw = delta(r.last?.weightKg ?? null, r.prev?.weightKg ?? null);
            const df = delta(r.last?.bodyFatPct ?? null, r.prev?.bodyFatPct ?? null);
            const sign = (d: number | null) => (d ? ` (${d > 0 ? "+" : ""}${String(d).replace(".", ",")})` : "");
            return (
              <button
                key={r.athleteId}
                type="button"
                onClick={() => setOpen(r)}
                className="grid w-full items-center hover:bg-[#FAFAFA]"
                style={{ gridTemplateColumns: "2fr 1fr 1fr 1fr", padding: "12px 20px", border: 0, borderBottom: i < list.length - 1 ? "1px solid #F8FAFC" : "none", background: "transparent", textAlign: "left", cursor: "pointer", fontSize: 13 }}
              >
                <span className="flex items-center" style={{ gap: 10, minWidth: 0 }}>
                  <Av name={r.name} size={32} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 600, color: "#111827" }}>{r.name}</span>
                    <span style={{ display: "block", fontSize: 11, color: "#94A3B8" }}>{r.team ?? "Sin equipo"}</span>
                  </span>
                </span>
                <span style={{ textAlign: "right", color: "#111827" }}>{fmtNum(r.last?.weightKg ?? null, "kg")}<span style={{ color: "#94A3B8" }}>{sign(dw)}</span></span>
                <span style={{ textAlign: "right", color: "#111827" }}>{fmtNum(r.last?.bodyFatPct ?? null, "%")}<span style={{ color: "#94A3B8" }}>{sign(df)}</span></span>
                <span style={{ textAlign: "right", color: r.last ? "#374151" : "#CBD5E1" }}>{r.last ? fmtDay(r.last.measuredAt) : "Sin medir"}</span>
              </button>
            );
          })
        )}
      </div>

      {open ? (
        <div style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(15,23,42,0.25)" }} onClick={() => { setOpen(null); load(); }}>
          <aside onClick={(e) => e.stopPropagation()} style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 640, maxWidth: "100vw", background: "#F8FAFC", boxShadow: "-12px 0 40px rgba(15,23,42,0.12)", display: "flex", flexDirection: "column" }}>
            <div className="flex items-center" style={{ gap: 12, padding: "18px 22px", background: "#FFF", borderBottom: "1px solid #E2E8F0" }}>
              <Av name={open.name} size={40} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700, color: "#111827" }}>{open.name}</div>
                <div style={{ fontSize: 12, color: "#94A3B8" }}>{open.team ?? "Sin equipo"}</div>
              </div>
              <button type="button" aria-label="Cerrar" onClick={() => { setOpen(null); load(); }}>
                <X size={18} color="#94A3B8" />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px" }}>
              <NutritionView athleteId={open.athleteId} canManage={canManage} />
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

/** One player's nutrition (drawer), opened from the club's Atletas or a team's roster. `memberId` is the club member. */
export function QuickNutrition({ memberId, name, canManage, onClose }: { memberId: string; name: string; canManage: boolean; onClose: () => void }) {
  const [athleteId, setAthleteId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    supabase.from("athletes").select("id").eq("institution_member_id", memberId).maybeSingle()
      .then(({ data }) => setAthleteId((data?.id as string | undefined) ?? null));
  }, [memberId]);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(15,23,42,0.25)" }} onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 640, maxWidth: "100vw", background: "#F8FAFC", boxShadow: "-12px 0 40px rgba(15,23,42,0.12)", display: "flex", flexDirection: "column" }}>
        <div className="flex items-center" style={{ gap: 12, padding: "18px 22px", background: "#FFF", borderBottom: "1px solid #E2E8F0" }}>
          <Av name={name} size={40} />
          <div style={{ flex: 1, fontSize: 16, fontWeight: 700, color: "#111827" }}>{name}</div>
          <button type="button" aria-label="Cerrar" onClick={onClose}><X size={18} color="#94A3B8" /></button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 22px" }}>
          {athleteId === undefined ? (
            <p style={{ fontSize: 13, color: "#94A3B8" }}>Cargando…</p>
          ) : athleteId === null ? (
            <p style={{ fontSize: 13, color: "#94A3B8" }}>No encontramos a este jugador en TOGO todavía.</p>
          ) : (
            <NutritionView athleteId={athleteId} canManage={canManage} />
          )}
        </div>
      </aside>
    </div>
  );
}
