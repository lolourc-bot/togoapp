/**
 * Where circuits sit in a session. A circuit's `at` is how many exercise blocks (A, B, C… — a superset counts as one)
 * come before it; circuits without `at` (older sessions) go at the end, as they always did.
 */
export type SessionStep<G, C> = { kind: "group"; group: G; gi: number } | { kind: "circuit"; circuit: C; ci: number };

export const circuitAt = (c: { at?: number }, groupCount: number) => Math.max(0, Math.min(c.at ?? groupCount, groupCount));

export function interleaveCircuits<G, C extends { at?: number }>(groups: G[], circuits: C[]): SessionStep<G, C>[] {
  const out: SessionStep<G, C>[] = [];
  for (let gi = 0; gi <= groups.length; gi++) {
    circuits.forEach((circuit, ci) => { if (circuitAt(circuit, groups.length) === gi) out.push({ kind: "circuit", circuit, ci }); });
    if (gi < groups.length) out.push({ kind: "group", group: groups[gi]!, gi });
  }
  return out;
}
