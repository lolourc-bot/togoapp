import { supabase } from "@/lib/supabase";

/**
 * The gym's cash register ("caja", migration 0084): open it with the cash in the drawer, record sales, expenses and
 * cash in / out with a payment method, and close it counting the cash. One open register per gym at a time.
 */
export type CashMethod = "cash" | "transfer" | "card";
export type CashKind = "sale" | "expense" | "in" | "out";

export const METHOD_LABEL: Record<CashMethod, string> = { cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta" };
export const KIND_LABEL: Record<CashKind, string> = { sale: "Venta", expense: "Gasto", in: "Ingreso", out: "Retiro" };

export type CashRegister = {
  id: string;
  number: number;
  openedAt: string;
  openingCash: number;
  closedAt: string | null;
  countedCash: number | null;
  notes: string | null;
};

export type CashMovement = {
  id: string;
  registerId: string;
  kind: CashKind;
  method: CashMethod;
  amount: number;
  description: string;
  memberId: string | null;
  createdAt: string;
};

type RegisterRow = { id: string; number: number; opened_at: string; opening_cash: number | string; closed_at: string | null; counted_cash: number | string | null; notes: string | null };
type MovementRow = { id: string; register_id: string; kind: CashKind; method: CashMethod; amount: number | string; description: string; member_id: string | null; created_at: string };

const toRegister = (r: RegisterRow): CashRegister => ({
  id: r.id,
  number: r.number,
  openedAt: r.opened_at,
  openingCash: Number(r.opening_cash),
  closedAt: r.closed_at,
  countedCash: r.counted_cash === null ? null : Number(r.counted_cash),
  notes: r.notes,
});
const toMovement = (r: MovementRow): CashMovement => ({
  id: r.id,
  registerId: r.register_id,
  kind: r.kind,
  method: r.method,
  amount: Number(r.amount),
  description: r.description,
  memberId: r.member_id,
  createdAt: r.created_at,
});

const friendly = (e: { message?: string } | null, fallback: string) => {
  const m = e?.message ?? "";
  if (/institution_cash|cash_open|cash_close|can_operate_cash/.test(m) && /does not exist|Could not find|schema cache/i.test(m)) return new Error("Falta correr la actualización de la base (0084) en Supabase.");
  return new Error(m.replace(/^.*?ERROR:\s*/, "") || fallback);
};

export async function fetchRegisters(institutionId: string, limit = 60): Promise<CashRegister[]> {
  const { data } = await supabase.from("institution_cash_registers").select("*").eq("institution_id", institutionId).order("number", { ascending: false }).limit(limit);
  return ((data ?? []) as RegisterRow[]).map(toRegister);
}

export async function fetchMovements(registerIds: string[]): Promise<CashMovement[]> {
  if (registerIds.length === 0) return [];
  const out: CashMovement[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase.from("institution_cash_movements").select("*").in("register_id", registerIds).order("created_at", { ascending: false }).range(from, from + 999);
    const rows = (data ?? []) as MovementRow[];
    out.push(...rows.map(toMovement));
    if (rows.length < 1000) break;
  }
  return out;
}

export async function openRegister(institutionId: string, openingCash: number): Promise<string> {
  const { data, error } = await supabase.rpc("cash_open", { p_institution: institutionId, p_opening: openingCash });
  if (error) throw friendly(error, "No se pudo abrir la caja");
  return String(data);
}

export async function closeRegister(registerId: string, countedCash: number | null, notes: string): Promise<void> {
  const { error } = await supabase.rpc("cash_close", { p_register: registerId, p_counted: countedCash, p_notes: notes });
  if (error) throw friendly(error, "No se pudo cerrar la caja");
}

export async function addMovement(
  institutionId: string,
  registerId: string,
  m: { kind: CashKind; method: CashMethod; amount: number; description: string; memberId?: string | null },
): Promise<void> {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from("institution_cash_movements").insert({
    institution_id: institutionId,
    register_id: registerId,
    kind: m.kind,
    method: m.kind === "in" || m.kind === "out" ? "cash" : m.method,
    amount: m.amount,
    description: m.description.trim(),
    member_id: m.memberId ?? null,
    created_by: u.user?.id ?? null,
  });
  if (error) throw friendly(error, "No se pudo guardar");
}

export async function removeMovement(id: string): Promise<void> {
  const { error } = await supabase.from("institution_cash_movements").delete().eq("id", id);
  if (error) throw friendly(error, "No se pudo borrar");
}

/** Money in (+) or out (−) of a movement. */
export const signed = (m: CashMovement) => (m.kind === "sale" || m.kind === "in" ? m.amount : -m.amount);

export type RegisterTotals = {
  byMethod: Record<CashMethod, number>;
  sales: number;
  expenses: number;
  /** Cash that should be in the drawer: opening + cash in − cash out. */
  expectedCash: number;
};

export function totalsFor(register: CashRegister, movements: CashMovement[]): RegisterTotals {
  const mine = movements.filter((m) => m.registerId === register.id);
  const byMethod: Record<CashMethod, number> = { cash: 0, transfer: 0, card: 0 };
  let sales = 0;
  let expenses = 0;
  for (const m of mine) {
    byMethod[m.method] += signed(m);
    if (m.kind === "sale") sales += m.amount;
    if (m.kind === "expense") expenses += m.amount;
  }
  return { byMethod, sales, expenses, expectedCash: register.openingCash + byMethod.cash };
}

export const money = (n: number) => `$ ${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;

/** "12.500,50" / "12500.5" / "$ 12.500" → 12500.5 */
export function parseMoney(s: string): number {
  const t = s.replace(/[^\d.,]/g, "");
  if (!t) return 0;
  const normalized = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /\.\d{3}(\.|$)/.test(t) ? t.replace(/\./g, "") : t;
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
