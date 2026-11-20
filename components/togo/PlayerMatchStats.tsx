import { useEffect, useState } from "react";
import { fetchPlayerStats, type PlayerStats } from "@/lib/matches";

/** Matches / starts / minutes of a club player, overall and over the last 30 days. */
export function PlayerMatchStats({ athleteIds, compact = false }: { athleteIds: string[]; compact?: boolean }) {
  const [all, setAll] = useState<PlayerStats | null>(null);
  const [recent, setRecent] = useState<PlayerStats | null>(null);
  const key = athleteIds.join(",");
  useEffect(() => {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const iso = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")}`;
    const sum = (m: Map<string, PlayerStats>): PlayerStats =>
      [...m.values()].reduce(
        (a, s) => ({ athleteId: a.athleteId, matches: a.matches + s.matches, starts: a.starts + s.starts, minutes: a.minutes + s.minutes, lastMatch: a.lastMatch && s.lastMatch ? (a.lastMatch > s.lastMatch ? a.lastMatch : s.lastMatch) : (a.lastMatch ?? s.lastMatch) }),
        { athleteId: "", matches: 0, starts: 0, minutes: 0, lastMatch: null } as PlayerStats,
      );
    Promise.all([fetchPlayerStats(athleteIds), fetchPlayerStats(athleteIds, iso)]).then(([a, r]) => {
      setAll(sum(a));
      setRecent(sum(r));
    });
  }, [key]);
  if (!all) return null;
  const items: [string, string][] = [
    ["Partidos", String(all.matches)],
    ["Titular", String(all.starts)],
    ["Minutos", `${all.minutes}'`],
    ["Últ. 30 días", `${recent?.minutes ?? 0}'`],
  ];
  return (
    <div className="flex" style={{ background: "#FFF", border: "1px solid #E2E8F0", borderRadius: 12, overflow: "hidden" }}>
      {items.map(([l, v], i) => (
        <div key={l} style={{ flex: 1, padding: compact ? "10px 0" : "14px 0", textAlign: "center", borderRight: i < items.length - 1 ? "1px solid #F1F5F9" : 0 }}>
          <div style={{ fontSize: compact ? 16 : 20, fontWeight: 800, color: "#111827" }}>{v}</div>
          <div style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>{l}</div>
        </div>
      ))}
    </div>
  );
}
