import { useEffect, useMemo, useState } from "react";
import { Download, Minus, Plus, Trash2 } from "@/components/togo/icons";
import { Header, Modal, ModalFooter, Field, card, darkBtn, outlineBtn } from "@/components/togo/InstScreens";
import { fetchInstitutionMembers, type InstitutionMember } from "@/lib/institution-members";
import {
  KIND_LABEL, METHOD_LABEL, addMovement, closeRegister, fetchMovements, fetchRegisters, money, openRegister, parseMoney, removeMovement, signed, totalsFor,
  type CashKind, type CashMethod, type CashMovement, type CashRegister,
} from "@/lib/cash-register";

/**
 * Gym cash register ("Caja"): today's register with sales, expenses and cash in / out by payment method, open and
 * close it, and the list of past registers. Online fees (Mercado Pago) stay in "Cobros online".
 */
const inputStyle: React.CSSProperties = { width: "100%", height: 40, borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFF", padding: "0 12px", fontSize: 14, color: "#111827", outline: "none", boxSizing: "border-box" };
const METHODS: CashMethod[] = ["cash", "transfer", "card"];
const KIND_COLOR: Record<CashKind, string> = { sale: "#16A34A", in: "#0272B7", expense: "#DC2626", out: "#D97706" };

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });
const fmtLongDay = (d: Date) => d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

type Draft = { kind: CashKind };

export function CashRegisterPanel({ institutionId, notify, goToOnline }: { institutionId: string; notify: (m: string) => void; goToOnline: () => void }) {
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"movs" | "cajas">("movs");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [opening, setOpening] = useState(false);
  const [closing, setClosing] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = async () => {
    try {
      const regs = await fetchRegisters(institutionId);
      setRegisters(regs);
      // Movements of the open register and the recent ones (for the history totals).
      setMovements(await fetchMovements(regs.slice(0, 31).map((r) => r.id)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la caja");
    }
    setLoading(false);
  };
  useEffect(() => {
    void load();
    fetchInstitutionMembers(institutionId).then(setMembers).catch(() => {});
  }, [institutionId]);

  const open = registers.find((r) => !r.closedAt) ?? null;
  const shown = viewing ? registers.find((r) => r.id === viewing) ?? open : open;
  const shownMovs = useMemo(() => (shown ? movements.filter((m) => m.registerId === shown.id) : []), [movements, shown]);
  const totals = shown ? totalsFor(shown, movements) : null;
  const memberName = (id: string | null) => (id ? members.find((m) => m.id === id)?.fullName ?? "Socio" : "");

  const remove = async (m: CashMovement) => {
    try { await removeMovement(m.id); notify("Movimiento borrado"); void load(); } catch (e) { notify(e instanceof Error ? e.message : "No se pudo borrar"); }
  };

  const exportCsv = () => {
    if (!shown) return;
    const rows = [["Hora", "Tipo", "Detalle", "Socio", "Medio", "Monto"], ...[...shownMovs].reverse().map((m) => [fmtTime(m.createdAt), KIND_LABEL[m.kind], m.description, memberName(m.memberId), METHOD_LABEL[m.method], String(signed(m)).replace(".", ",")])];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `caja-${shown.number}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const viewingClosed = !!(shown && shown.closedAt);

  return (
    <div>
      <Header title="Caja">
        <button type="button" style={outlineBtn} onClick={goToOnline}>Cobros online y cuotas</button>
      </Header>

      <div style={{ padding: "0 32px 32px", display: "flex", flexDirection: "column", gap: 16 }}>
        {error ? <div style={{ ...card, padding: 16, fontSize: 13, color: "#B91C1C", background: "#FEF2F2", borderColor: "#FECACA" }}>{error}</div> : null}

        {loading ? (
          <div style={{ ...card, padding: 32, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando…</div>
        ) : !shown ? (
          <div style={{ ...card, padding: 32, display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
            <span style={{ fontSize: 15, fontWeight: 600, color: "#111827" }}>No hay una caja abierta</span>
            <span style={{ fontSize: 13, color: "#64748B", maxWidth: 420 }}>Abrí la caja con el efectivo que hay en el cajón para empezar a cargar ventas, gastos y movimientos del día.</span>
            <button type="button" style={{ ...darkBtn, marginTop: 6 }} onClick={() => setOpening(true)}>Abrir caja</button>
          </div>
        ) : (
          <>
            {/* Summary */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <div style={{ ...card, padding: 18, display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 15, fontWeight: 600, color: "#111827", textTransform: "capitalize" }}>{fmtLongDay(new Date(shown.openedAt))}</span>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 600, borderRadius: 6, padding: "3px 8px", color: shown.closedAt ? "#64748B" : "#16A34A", background: shown.closedAt ? "#F1F5F9" : "#DCFCE7" }}>{shown.closedAt ? "Cerrada" : "Abierta"}</span>
                  <span style={{ fontSize: 12, color: "#64748B" }}>Caja Nº {shown.number} · desde las {fmtTime(shown.openedAt)}</span>
                </div>
                <span style={{ fontSize: 12, color: "#94A3B8" }}>Inicio en efectivo: {money(shown.openingCash)}</span>
              </div>
              <div style={{ ...card, padding: 18, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                {METHODS.map((m) => (
                  <div key={m} style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: 17, fontWeight: 600, color: "#111827", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{money(m === "cash" ? totals!.expectedCash : totals!.byMethod[m])}</span>
                    <span style={{ fontSize: 11, color: "#64748B" }}>{m === "cash" ? "Efectivo en caja" : METHOD_LABEL[m]}</span>
                  </div>
                ))}
              </div>
              <div style={{ ...card, padding: 18, display: "flex", gap: 16 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 17, fontWeight: 600, color: "#16A34A" }}>{money(totals!.sales)}</span>
                  <span style={{ fontSize: 11, color: "#64748B" }}>Ventas</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 17, fontWeight: 600, color: "#DC2626" }}>{money(totals!.expenses)}</span>
                  <span style={{ fontSize: 11, color: "#64748B" }}>Gastos</span>
                </div>
              </div>
            </div>

            {/* Actions */}
            {!viewingClosed ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button type="button" style={{ ...darkBtn, gap: 6 }} onClick={() => setDraft({ kind: "sale" })}><Plus size={14} /> Venta</button>
                <button type="button" style={{ ...outlineBtn, height: 36 }} onClick={() => setDraft({ kind: "expense" })}><Minus size={14} /> Gasto</button>
                <button type="button" style={{ ...outlineBtn, height: 36 }} onClick={() => setDraft({ kind: "in" })}><Plus size={14} /> Movimiento</button>
                <span style={{ flex: 1 }} />
                <button type="button" style={{ ...outlineBtn, height: 36 }} onClick={exportCsv}><Download size={14} /> Exportar</button>
                <button type="button" style={{ ...outlineBtn, height: 36, color: "#B91C1C", borderColor: "#FECACA" }} onClick={() => setClosing(true)}>Cerrar caja</button>
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "#64748B" }}>
                  Cerrada {fmtDay(shown.closedAt!)} {fmtTime(shown.closedAt!)}
                  {shown.countedCash !== null ? ` · contaste ${money(shown.countedCash)} (${shown.countedCash - totals!.expectedCash === 0 ? "sin diferencia" : `diferencia ${money(shown.countedCash - totals!.expectedCash)}`})` : ""}
                  {shown.notes ? ` · ${shown.notes}` : ""}
                </span>
                <span style={{ flex: 1 }} />
                <button type="button" style={{ ...outlineBtn, height: 36 }} onClick={exportCsv}><Download size={14} /> Exportar</button>
                <button type="button" style={{ ...outlineBtn, height: 36 }} onClick={() => setViewing(null)}>{open ? "Volver a la caja abierta" : "Cerrar"}</button>
              </div>
            )}
          </>
        )}

        {/* Tabs */}
        {!loading ? (
          <div style={{ ...card, overflow: "hidden" }}>
            <div style={{ display: "flex", borderBottom: "1px solid #E2E8F0" }}>
              {([["movs", shown ? `Movimientos de la caja Nº ${shown.number}` : "Movimientos"], ["cajas", "Cajas anteriores"]] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setTab(k)} style={{ padding: "12px 18px", fontSize: 13, fontWeight: tab === k ? 600 : 500, color: tab === k ? "#111827" : "#64748B", background: "none", border: 0, borderBottom: tab === k ? "2px solid #111827" : "2px solid transparent", cursor: "pointer" }}>{l}</button>
              ))}
            </div>

            {tab === "movs" ? (
              shownMovs.length === 0 ? (
                <div style={{ padding: 28, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>{shown ? "Todavía no hay movimientos en esta caja." : "Abrí la caja para empezar."}</div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 640 }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "#94A3B8", fontSize: 11 }}>
                        {["Hora", "Tipo", "Detalle", "Medio", "Monto", ""].map((h) => <th key={h} style={{ padding: "10px 16px", fontWeight: 500 }}>{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {shownMovs.map((m) => (
                        <tr key={m.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "10px 16px", color: "#64748B", whiteSpace: "nowrap" }}>{fmtTime(m.createdAt)}</td>
                          <td style={{ padding: "10px 16px" }}><span style={{ fontSize: 11, fontWeight: 600, color: KIND_COLOR[m.kind] }}>{KIND_LABEL[m.kind]}</span></td>
                          <td style={{ padding: "10px 16px", color: "#111827" }}>
                            {m.description || "—"}
                            {m.memberId ? <span style={{ color: "#94A3B8" }}> · {memberName(m.memberId)}</span> : null}
                          </td>
                          <td style={{ padding: "10px 16px", color: "#374151" }}>{METHOD_LABEL[m.method]}</td>
                          <td style={{ padding: "10px 16px", fontWeight: 600, color: signed(m) >= 0 ? "#111827" : "#DC2626", whiteSpace: "nowrap" }}>{signed(m) >= 0 ? "" : "− "}{money(m.amount)}</td>
                          <td style={{ padding: "10px 16px", textAlign: "right" }}>
                            {!viewingClosed ? (
                              <button type="button" aria-label="Borrar movimiento" onClick={() => void remove(m)} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><Trash2 size={14} color="#CBD5E1" /></button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : registers.filter((r) => r.closedAt).length === 0 ? (
              <div style={{ padding: 28, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Todavía no cerraste ninguna caja.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 720 }}>
                  <thead>
                    <tr style={{ textAlign: "left", color: "#94A3B8", fontSize: 11 }}>
                      {["Nº", "Abrió", "Cerró", "Ventas", "Gastos", "Efectivo esperado", "Contado", ""].map((h) => <th key={h} style={{ padding: "10px 16px", fontWeight: 500 }}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {registers.filter((r) => r.closedAt).map((r) => {
                      const t = totalsFor(r, movements);
                      const diff = r.countedCash === null ? null : r.countedCash - t.expectedCash;
                      return (
                        <tr key={r.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "10px 16px", fontWeight: 600 }}>{r.number}</td>
                          <td style={{ padding: "10px 16px", color: "#64748B", whiteSpace: "nowrap" }}>{fmtDay(r.openedAt)} {fmtTime(r.openedAt)}</td>
                          <td style={{ padding: "10px 16px", color: "#64748B", whiteSpace: "nowrap" }}>{fmtDay(r.closedAt!)} {fmtTime(r.closedAt!)}</td>
                          <td style={{ padding: "10px 16px", color: "#16A34A" }}>{money(t.sales)}</td>
                          <td style={{ padding: "10px 16px", color: "#DC2626" }}>{money(t.expenses)}</td>
                          <td style={{ padding: "10px 16px" }}>{money(t.expectedCash)}</td>
                          <td style={{ padding: "10px 16px" }}>
                            {r.countedCash === null ? "—" : money(r.countedCash)}
                            {diff ? <span style={{ fontSize: 11, color: diff < 0 ? "#DC2626" : "#16A34A" }}> ({diff > 0 ? "+" : "−"}{money(Math.abs(diff))})</span> : null}
                          </td>
                          <td style={{ padding: "10px 16px", textAlign: "right" }}>
                            <button type="button" onClick={() => { setViewing(r.id); setTab("movs"); window.scrollTo({ top: 0, behavior: "smooth" }); }} style={{ fontSize: 12, fontWeight: 600, color: "#0272B7", background: "none", border: 0, cursor: "pointer" }}>Ver</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {opening ? <OpenModal onClose={() => setOpening(false)} onOpen={async (amount) => { await openRegister(institutionId, amount); setOpening(false); notify("Caja abierta"); setViewing(null); void load(); }} /> : null}
      {closing && open && totals ? (
        <CloseModal expected={totalsFor(open, movements).expectedCash} onClose={() => setClosing(false)} onConfirm={async (counted, notes) => {
          await closeRegister(open.id, counted, notes);
          setClosing(false);
          notify(`Caja Nº ${open.number} cerrada`);
          void load();
        }} />
      ) : null}
      {draft && open ? (
        <MovementModal kind={draft.kind} members={members} onClose={() => setDraft(null)} onSave={async (m) => {
          await addMovement(institutionId, open.id, m);
          setDraft(null);
          notify(`${KIND_LABEL[m.kind]} cargada`.replace("Ingreso cargada", "Ingreso cargado").replace("Retiro cargada", "Retiro cargado").replace("Gasto cargada", "Gasto cargado"));
          void load();
        }} />
      ) : null}
    </div>
  );
}

function MoneyInput({ value, onChange, autoFocus = false }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div style={{ position: "relative" }}>
      <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: "#94A3B8" }}>$</span>
      <input inputMode="decimal" autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" style={{ ...inputStyle, paddingLeft: 26 }} />
    </div>
  );
}

function OpenModal({ onClose, onOpen }: { onClose: () => void; onOpen: (amount: number) => Promise<void> }) {
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal title="Abrir caja" width={420} onClose={onClose} footer={<ModalFooter onCancel={onClose} ok={busy ? "Abriendo…" : "Abrir caja"} disabled={busy} onOk={async () => {
      setBusy(true);
      try { await onOpen(parseMoney(amount)); } catch (e) { setErr(e instanceof Error ? e.message : "No se pudo abrir"); setBusy(false); }
    }} />}>
      <Field label="Efectivo con el que arranca el cajón"><MoneyInput value={amount} onChange={setAmount} autoFocus /></Field>
      {err ? <span style={{ fontSize: 12, color: "#B91C1C" }}>{err}</span> : null}
    </Modal>
  );
}

function CloseModal({ expected, onClose, onConfirm }: { expected: number; onClose: () => void; onConfirm: (counted: number | null, notes: string) => Promise<void> }) {
  const [counted, setCounted] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const c = counted.trim() ? parseMoney(counted) : null;
  const diff = c === null ? null : c - expected;
  return (
    <Modal title="Cerrar caja" width={440} onClose={onClose} footer={<ModalFooter onCancel={onClose} ok={busy ? "Cerrando…" : "Cerrar caja"} disabled={busy} onOk={async () => {
      setBusy(true);
      try { await onConfirm(c, notes); } catch (e) { setErr(e instanceof Error ? e.message : "No se pudo cerrar"); setBusy(false); }
    }} />}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#374151" }}>
        <span>Efectivo que debería haber</span>
        <span style={{ fontWeight: 600 }}>{money(expected)}</span>
      </div>
      <Field label="Efectivo que contaste (opcional)"><MoneyInput value={counted} onChange={setCounted} autoFocus /></Field>
      {diff !== null ? (
        <span style={{ fontSize: 13, fontWeight: 600, color: diff === 0 ? "#16A34A" : diff < 0 ? "#DC2626" : "#D97706" }}>
          {diff === 0 ? "Coincide justo" : diff < 0 ? `Faltan ${money(-diff)}` : `Sobran ${money(diff)}`}
        </span>
      ) : null}
      <Field label="Nota (opcional)"><input style={inputStyle} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. retiré el efectivo para el banco" /></Field>
      <span style={{ fontSize: 12, color: "#94A3B8" }}>Después de cerrarla no se pueden cargar ni borrar movimientos. Para seguir, abrí una nueva.</span>
      {err ? <span style={{ fontSize: 12, color: "#B91C1C" }}>{err}</span> : null}
    </Modal>
  );
}

const TITLES: Record<CashKind, string> = { sale: "Nueva venta", expense: "Nuevo gasto", in: "Movimiento de efectivo", out: "Movimiento de efectivo" };

export function MovementModal({ kind: initialKind, members, presetMember, onClose, onSave, note }: {
  kind: CashKind;
  members: InstitutionMember[];
  presetMember?: InstitutionMember | null;
  onClose: () => void;
  onSave: (m: { kind: CashKind; method: CashMethod; amount: number; description: string; memberId: string | null }) => Promise<void>;
  note?: string;
}) {
  const [kind, setKind] = useState<CashKind>(initialKind);
  const [memberId, setMemberId] = useState<string>(presetMember?.id ?? "");
  const memberFor = (id: string) => members.find((m) => m.id === id) ?? (presetMember && presetMember.id === id ? presetMember : null);
  const priceOf = (m: InstitutionMember | null) => (m?.planAmount ? String(m.planAmount / 100) : "");
  const [description, setDescription] = useState(initialKind === "sale" && presetMember ? `Abono ${presetMember.plan ?? ""}`.trim() : "");
  const [amount, setAmount] = useState(initialKind === "sale" ? priceOf(presetMember ?? null) : "");
  const [method, setMethod] = useState<CashMethod>("cash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cashMove = kind === "in" || kind === "out";
  const value = parseMoney(amount);

  const pickMember = (id: string) => {
    setMemberId(id);
    const m = memberFor(id);
    if (m && !description.trim()) setDescription(`Abono ${m.plan ?? ""}`.trim());
    if (m && !amount.trim()) setAmount(priceOf(m));
  };

  return (
    <Modal title={TITLES[kind]} width={460} onClose={onClose} footer={<ModalFooter onCancel={onClose} ok={busy ? "Guardando…" : "Guardar"} disabled={busy || value <= 0} onOk={async () => {
      setBusy(true);
      try {
        await onSave({ kind, method: cashMove ? "cash" : method, amount: value, description: description.trim() || (kind === "sale" ? "Venta" : kind === "expense" ? "Gasto" : kind === "in" ? "Ingreso de efectivo" : "Retiro de efectivo"), memberId: kind === "sale" && memberId ? memberId : null });
      } catch (e) {
        setErr(e instanceof Error ? e.message : "No se pudo guardar");
        setBusy(false);
      }
    }} />}>
      {note ? <span style={{ fontSize: 13, color: "#374151" }}>{note}</span> : null}
      {cashMove ? (
        <div style={{ display: "flex", gap: 8 }}>
          {(["in", "out"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} style={{ flex: 1, height: 38, borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer", border: kind === k ? "none" : "1px solid #E2E8F0", background: kind === k ? "#111827" : "#FFF", color: kind === k ? "#FFF" : "#374151" }}>
              {k === "in" ? "Ingreso de efectivo" : "Retiro de efectivo"}
            </button>
          ))}
        </div>
      ) : null}
      {kind === "sale" ? (
        <Field label="Socio (opcional)">
          <select style={inputStyle} value={memberId} onChange={(e) => pickMember(e.target.value)}>
            <option value="">Sin socio (venta suelta)</option>
            {[...(presetMember && !members.some((m) => m.id === presetMember.id) ? [presetMember] : []), ...members].map((m) => <option key={m.id} value={m.id}>{m.fullName}</option>)}
          </select>
        </Field>
      ) : null}
      <Field label={kind === "sale" ? "Concepto" : kind === "expense" ? "En qué se gastó" : "Motivo"}>
        <input style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind === "sale" ? "Ej. Abono mensual, pase diario, agua" : kind === "expense" ? "Ej. Limpieza, insumos, luz" : "Ej. cambio para el día, depósito al banco"} />
      </Field>
      <Field label="Monto"><MoneyInput value={amount} onChange={setAmount} autoFocus={!presetMember} /></Field>
      {!cashMove ? (
        <Field label="Medio de pago">
          <div style={{ display: "flex", gap: 8 }}>
            {METHODS.map((m) => (
              <button key={m} type="button" onClick={() => setMethod(m)} style={{ flex: 1, height: 38, borderRadius: 10, fontSize: 13, cursor: "pointer", fontWeight: method === m ? 600 : 500, border: method === m ? "none" : "1px solid #E2E8F0", background: method === m ? "#111827" : "#FFF", color: method === m ? "#FFF" : "#374151" }}>{METHOD_LABEL[m]}</button>
            ))}
          </div>
        </Field>
      ) : null}
      {err ? <span style={{ fontSize: 12, color: "#B91C1C" }}>{err}</span> : null}
    </Modal>
  );
}
