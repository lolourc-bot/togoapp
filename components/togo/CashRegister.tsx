import { Fragment, useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronLeft, ChevronRight, Pencil, Plus, Search, X } from "@/components/togo/icons";
import { Header, Modal, ModalFooter, Field, card, outlineBtn } from "@/components/togo/InstScreens";
import { Dropdown } from "@/components/togo/Dropdown";
import { fetchInstitutionMembers, type InstitutionMember } from "@/lib/institution-members";
import {
  KIND_LABEL, METHOD_LABEL, addMovement, archivePlan, closeRegister, fetchMovements, fetchPlans, fetchRegisters, money, openRegister, parseMoney,
  removeMovement, savePlan, signed, totalsFor,
  type CashKind, type CashMethod, type CashMovement, type CashRegister, type GymPlan,
} from "@/lib/cash-register";

/**
 * Gym cash register ("Caja"), laid out like the till software gyms already use: today's register with its number
 * and status, cash / other / total, big "+ Venta / + Gasto / + Movimiento" buttons, and tabs for a quick sale, the
 * receipts, the register's detail, the plans the gym sells ("Abonos") and past registers.
 */
const BLUE = "#0272B7";
const inputStyle: React.CSSProperties = { width: "100%", height: 40, borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFF", padding: "0 12px", fontSize: 14, color: "#111827", outline: "none", boxSizing: "border-box" };
const METHODS: CashMethod[] = ["cash", "transfer", "card"];
const KIND_COLOR: Record<CashKind, string> = { sale: "#16A34A", in: BLUE, expense: "#DC2626", out: "#D97706" };
const bigBtn: React.CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, height: 48, padding: "0 18px", borderRadius: 10, border: 0, background: BLUE, color: "#FFF", fontSize: 14, fontWeight: 600, letterSpacing: 0.3, cursor: "pointer", whiteSpace: "nowrap" };
const th: React.CSSProperties = { padding: "12px 14px", fontWeight: 500, fontSize: 12, color: "#64748B", textAlign: "left", borderBottom: "1px solid #E2E8F0", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: "12px 14px", fontSize: 13, color: "#111827", borderBottom: "1px solid #F1F5F9" };

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
const fmtShort = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${fmtTime(iso)}`; };
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });
const fmtHeaderDay = (d: Date) => {
  const s = d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "short", year: "numeric" }).replace(",", "").replace(/\.$/, "");
  return s.replace(/(^|\s)\S/g, (c) => c.toUpperCase()).replace(/ De /g, " ");
};

type Tab = "venta" | "comprobantes" | "detalle" | "abonos" | "cajas";
const TABS: [Tab, string][] = [["venta", "+ Venta"], ["comprobantes", "Comprobantes"], ["detalle", "Detalle caja"], ["abonos", "Abonos"], ["cajas", "Cajas"]];

export function CashRegisterPanel({ institutionId, notify, goToOnline }: { institutionId: string; notify: (m: string) => void; goToOnline: () => void }) {
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [movements, setMovements] = useState<CashMovement[]>([]);
  const [members, setMembers] = useState<InstitutionMember[]>([]);
  const [plans, setPlans] = useState<GymPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("comprobantes");
  const [draft, setDraft] = useState<CashKind | null>(null);
  const [opening, setOpening] = useState(false);
  const [closing, setClosing] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = async () => {
    try {
      const regs = await fetchRegisters(institutionId);
      setRegisters(regs);
      setMovements(await fetchMovements(regs.slice(0, 31).map((r) => r.id)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar la caja");
    }
    setLoading(false);
  };
  const loadPlans = () => fetchPlans(institutionId).then(setPlans).catch(() => {});
  const loadMembers = () => fetchInstitutionMembers(institutionId).then(setMembers).catch(() => {});
  useEffect(() => { void load(); void loadMembers(); void loadPlans(); }, [institutionId]);

  const open = registers.find((r) => !r.closedAt) ?? null;
  const shown = viewing ? registers.find((r) => r.id === viewing) ?? open : open;
  const shownMovs = useMemo(() => (shown ? movements.filter((m) => m.registerId === shown.id) : []), [movements, shown]);
  const totals = shown ? totalsFor(shown, movements) : null;
  const viewingClosed = !!shown?.closedAt;
  const cash = totals?.expectedCash ?? 0;
  const others = totals ? totals.byMethod.transfer + totals.byMethod.card : 0;

  const save = async (m: Parameters<typeof addMovement>[2]) => {
    let registerId = open?.id;
    if (!registerId) registerId = await openRegister(institutionId, 0);
    await addMovement(institutionId, registerId, m);
    notify(m.kind === "sale" ? "Venta cargada" : m.kind === "expense" ? "Gasto cargado" : "Movimiento cargado");
    await load();
    if (m.planId) void loadMembers();
  };
  const voidMovement = async (m: CashMovement) => {
    try { await removeMovement(m.id); notify("Comprobante anulado"); void load(); } catch (e) { notify(e instanceof Error ? e.message : "No se pudo anular"); }
  };

  return (
    <div>
      <Header title="Caja">
        <button type="button" style={outlineBtn} onClick={goToOnline}>Cobros online y cuotas</button>
      </Header>

      <div style={{ padding: "0 32px 32px", display: "flex", flexDirection: "column", gap: 16 }}>
        {error ? <div style={{ ...card, padding: 16, fontSize: 13, color: "#B91C1C", background: "#FEF2F2", borderColor: "#FECACA" }}>{error}</div> : null}

        {/* Top: day + number, totals, actions */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12 }}>
          <div style={{ ...card, padding: "18px 22px", display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
              <span style={{ fontSize: 19, fontWeight: 600, color: "#111827" }}>{fmtHeaderDay(shown ? new Date(shown.openedAt) : new Date())}</span>
              <span style={{ fontSize: 13, fontWeight: 600, borderRadius: 6, padding: "4px 12px", color: "#FFF", background: shown && !shown.closedAt ? "#10B981" : "#94A3B8" }}>{shown && !shown.closedAt ? "Abierta" : "Cerrada"}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <span style={{ fontSize: 13, color: "#64748B" }}>Caja Nº</span>
              <span style={{ fontSize: 30, fontWeight: 600, color: "#111827", lineHeight: 1.1 }}>{shown?.number ?? "—"}</span>
            </div>
          </div>
          <div style={{ ...card, padding: "18px 12px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)" }}>
            {[["Efectivo", cash, true], ["Otros", others, false], ["Total", cash + others, true]].map(([l, v, big], i) => (
              <div key={String(l)} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, borderLeft: i ? "1px solid #E2E8F0" : "none", minWidth: 0, padding: "0 6px" }}>
                <span style={{ fontSize: big ? 20 : 16, fontWeight: 600, color: "#111827", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{money(v as number)}</span>
                <span style={{ fontSize: 12, color: "#374151" }}>{String(l)}</span>
              </div>
            ))}
          </div>
          <div style={{ ...card, padding: 16, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {open && !viewingClosed ? (
              <>
                <button type="button" style={bigBtn} onClick={() => setDraft("sale")}><Plus size={15} /> VENTA</button>
                <button type="button" style={bigBtn} onClick={() => setDraft("expense")}><Plus size={15} /> GASTO</button>
                <button type="button" style={bigBtn} onClick={() => setDraft("in")}><Plus size={15} /> MOVIMIENTO</button>
              </>
            ) : viewingClosed ? (
              <button type="button" style={{ ...bigBtn, background: "#FFF", color: "#111827", border: "1px solid #E2E8F0" }} onClick={() => setViewing(null)}>{open ? "Volver a la caja abierta" : "Volver"}</button>
            ) : (
              <button type="button" style={bigBtn} onClick={() => setOpening(true)} disabled={loading}>ABRIR CAJA</button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ ...card, overflow: "hidden" }}>
          <div style={{ display: "flex", borderBottom: "1px solid #E2E8F0", overflowX: "auto" }}>
            {TABS.map(([k, l]) => (
              <button key={k} type="button" onClick={() => setTab(k)} style={{ padding: "16px 22px", fontSize: 14, fontWeight: tab === k ? 600 : 500, color: tab === k ? "#111827" : "#64748B", background: tab === k ? "#FFF" : "transparent", border: 0, borderTop: tab === k ? `3px solid ${BLUE}` : "3px solid transparent", cursor: "pointer", whiteSpace: "nowrap" }}>{l}</button>
            ))}
          </div>
          <div style={{ padding: 20 }}>
            {loading ? (
              <div style={{ padding: 24, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>Cargando…</div>
            ) : tab === "venta" ? (
              viewingClosed ? <Empty text="Esta caja está cerrada: volvé a la caja abierta para vender." /> : (
                <QuickSale members={members} plans={plans.filter((p) => p.active)} noOpen={!open} onSave={save} goToPlans={() => setTab("abonos")} />
              )
            ) : tab === "comprobantes" ? (
              <Receipts movements={shownMovs} members={members} plans={plans} canVoid={!viewingClosed && !!open} onVoid={voidMovement} title={shown ? `Caja Nº ${shown.number}` : "Caja"} />
            ) : tab === "detalle" ? (
              shown && totals ? <Detail register={shown} movements={shownMovs} onClose={!viewingClosed ? () => setClosing(true) : null} /> : <Empty text="No hay una caja abierta. Abrila para empezar el día." />
            ) : tab === "abonos" ? (
              <Plans institutionId={institutionId} plans={plans} members={members} reload={loadPlans} notify={notify} />
            ) : (
              <History registers={registers} movements={movements} onView={(id) => { setViewing(id); setTab("comprobantes"); }} />
            )}
          </div>
        </div>
      </div>

      {opening ? <OpenModal onClose={() => setOpening(false)} onOpen={async (amount) => { await openRegister(institutionId, amount); setOpening(false); notify("Caja abierta"); setViewing(null); void load(); }} /> : null}
      {closing && open ? (
        <CloseModal expected={totalsFor(open, movements).expectedCash} onClose={() => setClosing(false)} onConfirm={async (counted, notes) => {
          await closeRegister(open.id, counted, notes);
          setClosing(false);
          notify(`Caja Nº ${open.number} cerrada`);
          void load();
        }} />
      ) : null}
      {draft && open ? <MovementModal kind={draft} members={members} plans={plans.filter((p) => p.active)} onClose={() => setDraft(null)} onSave={async (m) => { await save(m); setDraft(null); }} /> : null}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div style={{ padding: 28, textAlign: "center", fontSize: 13, color: "#94A3B8" }}>{text}</div>;
}

/* ── + Venta: quick sale ── */

function QuickSale({ members, plans, noOpen, onSave, goToPlans }: {
  members: InstitutionMember[]; plans: GymPlan[]; noOpen: boolean; goToPlans: () => void;
  onSave: (m: { kind: CashKind; method: CashMethod; amount: number; description: string; memberId: string | null; planId: string | null }) => Promise<void>;
}) {
  const [memberId, setMemberId] = useState("");
  const [planId, setPlanId] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<CashMethod>("cash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const plan = plans.find((p) => p.id === planId) ?? null;
  const value = parseMoney(amount);

  const pickPlan = (id: string) => {
    setPlanId(id);
    const p = plans.find((x) => x.id === id);
    if (p) { setAmount(String(p.price)); setDescription(p.name); }
  };
  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await onSave({ kind: "sale", method, amount: value, description: description.trim() || plan?.name || "Venta", memberId: memberId || null, planId: planId || null });
      setMemberId(""); setPlanId(""); setDescription(""); setAmount(""); setMethod("cash");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo guardar");
    }
    setBusy(false);
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, alignItems: "end", maxWidth: 980 }}>
      <Field label="Cliente">
        <Dropdown value={memberId} onChange={setMemberId} placeholder="Sin socio (venta suelta)" options={[{ value: "", label: "Sin socio (venta suelta)" }, ...members.map((m) => ({ value: m.id, label: m.fullName }))]} />
      </Field>
      <Field label="Abono">
        {plans.length ? (
          <Dropdown value={planId} onChange={pickPlan} placeholder="Otro concepto" options={[{ value: "", label: "Otro concepto" }, ...plans.map((p) => ({ value: p.id, label: `${p.name} · ${money(p.price)}` }))]} />
        ) : (
          <button type="button" onClick={goToPlans} style={{ ...inputStyle, textAlign: "left", color: BLUE, fontWeight: 600, cursor: "pointer" }}>+ Crear abonos</button>
        )}
      </Field>
      <Field label="Detalle"><input style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={plan ? plan.name : "Ej. pase diario, agua, remera"} /></Field>
      <Field label="Importe"><MoneyInput value={amount} onChange={setAmount} /></Field>
      <Field label="Medio de pago"><MethodPicker value={method} onChange={setMethod} /></Field>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <button type="button" onClick={() => void submit()} disabled={busy || value <= 0} style={{ ...bigBtn, height: 40, opacity: busy || value <= 0 ? 0.5 : 1 }}>{busy ? "Guardando…" : "Cobrar"}</button>
      </div>
      <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#94A3B8" }}>
        {plan && memberId ? `Al cobrar, ${members.find((m) => m.id === memberId)?.fullName ?? "el socio"} queda con el abono "${plan.name}".` : null}
        {noOpen ? " No hay una caja abierta: al cobrar se abre una con $0 de inicio." : null}
        {err ? <span style={{ color: "#B91C1C" }}> {err}</span> : null}
      </div>
    </div>
  );
}

/* ── Comprobantes ── */

function Receipts({ movements, members, plans, canVoid, onVoid, title }: { movements: CashMovement[]; members: InstitutionMember[]; plans: GymPlan[]; canVoid: boolean; onVoid: (m: CashMovement) => void; title: string }) {
  const [perPage, setPerPage] = useState(25);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<string | null>(null);
  const [confirmVoid, setConfirmVoid] = useState<string | null>(null);
  const memberName = (id: string | null) => (id ? members.find((m) => m.id === id)?.fullName ?? "Socio" : "—");
  const tipo = (m: CashMovement) => (m.planId ? "Abono" : KIND_LABEL[m.kind]);
  const rows = movements.map((m, i) => ({ m, no: m.receiptNo ?? movements.length - i }));
  const query = q.trim().toLowerCase();
  const filtered = query ? rows.filter(({ m, no }) => [String(no), memberName(m.memberId), m.description, tipo(m), METHOD_LABEL[m.method]].some((x) => x.toLowerCase().includes(query))) : rows;
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const cur = Math.min(page, pages - 1);
  const pageRows = filtered.slice(cur * perPage, cur * perPage + perPage);

  const table = (): string[][] => [["Comprobante", "Fecha", "Cliente", "Detalle", "Tipo", "Medio", "Importe"], ...filtered.map(({ m, no }) => [String(no), fmtShort(m.createdAt), memberName(m.memberId), m.description, tipo(m), METHOD_LABEL[m.method], String(signed(m))])];
  const download = (name: string, type: string, body: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const csv = () => download(`${title}.csv`, "text/csv;charset=utf-8", "﻿" + table().map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(";")).join("\n"));
  const htmlTable = () => `<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;font-family:Arial;font-size:12px">${table().map((r, i) => `<tr>${r.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join("")}</tr>`).join("")}</table>`;
  const excel = () => download(`${title}.xls`, "application/vnd.ms-excel", `<html><head><meta charset="utf-8"></head><body>${htmlTable()}</body></html>`);
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="font-family:Arial"><h3>${esc(title)}</h3>${htmlTable()}</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };
  const copy = () => void navigator.clipboard?.writeText(table().map((r) => r.join("\t")).join("\n"));

  const tool: React.CSSProperties = { height: 34, padding: "0 14px", borderRadius: 8, border: 0, background: BLUE, color: "#FFF", fontSize: 13, fontWeight: 500, cursor: "pointer" };
  const pageBtn = (active: boolean): React.CSSProperties => ({ minWidth: 34, height: 34, padding: "0 10px", borderRadius: 8, border: active ? "none" : "1px solid #E2E8F0", background: active ? "#14B8A6" : "#FFF", color: active ? "#FFF" : "#64748B", fontSize: 13, cursor: "pointer" });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: "#374151" }}>Mostrar</span>
        <div style={{ width: 80 }}><Dropdown value={String(perPage)} options={["10", "25", "50", "100"]} onChange={(v) => { setPerPage(Number(v)); setPage(0); }} height={36} fontSize={13} /></div>
        <span style={{ fontSize: 13, color: "#374151" }}>por página</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6, height: 36, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 10px", minWidth: 200 }}>
          <Search size={13} color="#94A3B8" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Buscar" style={{ border: 0, outline: "none", fontSize: 13, flex: 1, minWidth: 0 }} />
        </div>
        <span style={{ flex: 1 }} />
        <button type="button" style={pageBtn(false)} disabled={cur === 0} onClick={() => setPage(cur - 1)}><ChevronLeft size={13} /> Anterior</button>
        {Array.from({ length: pages }, (_, i) => i).filter((i) => Math.abs(i - cur) <= 2 || i === 0 || i === pages - 1).map((i) => (
          <button key={i} type="button" style={pageBtn(i === cur)} onClick={() => setPage(i)}>{i + 1}</button>
        ))}
        <button type="button" style={pageBtn(false)} disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Siguiente <ChevronRight size={13} /></button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: "#374151" }}>{filtered.length ? `Mostrando ${cur * perPage + 1} a ${Math.min(filtered.length, cur * perPage + perPage)} de ${filtered.length}` : "Sin comprobantes"}</span>
        <span style={{ flex: 1 }} />
        <div style={{ display: "flex", gap: 4 }}>
          <button type="button" style={tool} onClick={copy}>Copiar</button>
          <button type="button" style={tool} onClick={csv}>CSV</button>
          <button type="button" style={tool} onClick={excel}>Excel</button>
          <button type="button" style={tool} onClick={print}>PDF</button>
          <button type="button" style={tool} onClick={print}>Imprimir</button>
        </div>
      </div>
      <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
          <thead>
            <tr>{["Comprobante", "Fecha", "Cliente", "Detalle", "Tipo", "Medio", "Importe", "Acciones"].map((h) => <th key={h} style={th}>{h}</th>)}</tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr><td colSpan={8} style={{ ...td, textAlign: "center", color: "#94A3B8", padding: 28 }}>{movements.length ? "No hay comprobantes con esa búsqueda." : "Todavía no hay comprobantes en esta caja."}</td></tr>
            ) : pageRows.map(({ m, no }, i) => (
              <Fragment key={m.id}>
                <tr style={{ background: i % 2 ? "#FFF" : "#F8FAFC" }}>
                  <td style={td}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <button type="button" aria-label="Ver detalle" onClick={() => setDetail(detail === m.id ? null : m.id)} style={{ width: 22, height: 22, borderRadius: "50%", border: 0, background: BLUE, color: "#FFF", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: 14, lineHeight: 1 }}>{detail === m.id ? "−" : "+"}</button>
                      {no}
                    </span>
                  </td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtShort(m.createdAt)}</td>
                  <td style={td}>{memberName(m.memberId)}</td>
                  <td style={td}>{m.description || "—"}</td>
                  <td style={td}><span style={{ color: m.planId ? BLUE : KIND_COLOR[m.kind], fontWeight: 600, fontSize: 12 }}>{tipo(m)}</span></td>
                  <td style={td}>{METHOD_LABEL[m.method]}</td>
                  <td style={{ ...td, fontWeight: 600, whiteSpace: "nowrap", color: signed(m) < 0 ? "#DC2626" : "#111827" }}>{signed(m) < 0 ? "− " : ""}{money(m.amount)}</td>
                  <td style={td}>
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                      {canVoid ? (
                        confirmVoid === m.id ? (
                          <>
                            <button type="button" onClick={() => { setConfirmVoid(null); onVoid(m); }} style={{ fontSize: 12, fontWeight: 600, color: "#DC2626", background: "none", border: 0, cursor: "pointer" }}>Anular</button>
                            <button type="button" onClick={() => setConfirmVoid(null)} style={{ fontSize: 12, color: "#94A3B8", background: "none", border: 0, cursor: "pointer" }}>No</button>
                          </>
                        ) : (
                          <button type="button" aria-label="Anular comprobante" title="Anular" onClick={() => setConfirmVoid(m.id)} style={{ width: 22, height: 22, borderRadius: "50%", border: 0, background: "#EF4444", color: "#FFF", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}><X size={12} /></button>
                        )
                      ) : null}
                      <button type="button" aria-label="Detalle" title="Detalle" onClick={() => setDetail(detail === m.id ? null : m.id)} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0 }}><AlertCircle size={20} color="#14B8A6" /></button>
                    </span>
                  </td>
                </tr>
                {detail === m.id ? (
                  <tr>
                    <td colSpan={8} style={{ ...td, background: "#F1F5F9", fontSize: 12, color: "#374151" }}>
                      Comprobante {no} · {fmtDay(m.createdAt)} {fmtTime(m.createdAt)} · {tipo(m)}{m.planId ? ` (${plans.find((p) => p.id === m.planId)?.name ?? "abono"})` : ""} · {METHOD_LABEL[m.method]} · {money(m.amount)}
                      {m.memberId ? ` · Cliente: ${memberName(m.memberId)}` : ""}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/* ── Detalle caja ── */

function Detail({ register, movements, onClose }: { register: CashRegister; movements: CashMovement[]; onClose: (() => void) | null }) {
  const sum = (kind: CashKind, method?: CashMethod) => movements.filter((m) => m.kind === kind && (!method || m.method === method)).reduce((a, m) => a + m.amount, 0);
  const t = totalsFor(register, movements);
  const rows: [string, number, string?][] = [
    ["Efectivo al abrir", register.openingCash],
    ...METHODS.map((m) => [`Ventas en ${METHOD_LABEL[m].toLowerCase()}`, sum("sale", m)] as [string, number]),
    ...METHODS.map((m) => [`Gastos en ${METHOD_LABEL[m].toLowerCase()}`, -sum("expense", m)] as [string, number]),
    ["Ingresos de efectivo", sum("in")],
    ["Retiros de efectivo", -sum("out")],
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 560 }}>
      <div style={{ fontSize: 13, color: "#64748B" }}>
        Abierta {fmtDay(register.openedAt)} {fmtTime(register.openedAt)}
        {register.closedAt ? ` · cerrada ${fmtDay(register.closedAt)} ${fmtTime(register.closedAt)}` : ""}
      </div>
      <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden" }}>
        {rows.filter(([, v], i) => i === 0 || v !== 0).map(([l, v]) => (
          <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", borderBottom: "1px solid #F1F5F9", fontSize: 13 }}>
            <span style={{ color: "#374151" }}>{l}</span>
            <span style={{ fontWeight: 600, color: v < 0 ? "#DC2626" : "#111827" }}>{v < 0 ? "− " : ""}{money(Math.abs(v))}</span>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 14px", background: "#F8FAFC", fontSize: 14 }}>
          <span style={{ fontWeight: 600 }}>Efectivo que debería haber</span>
          <span style={{ fontWeight: 600 }}>{money(t.expectedCash)}</span>
        </div>
        {register.countedCash !== null ? (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", fontSize: 13 }}>
            <span>Contado al cerrar</span>
            <span style={{ fontWeight: 600, color: register.countedCash === t.expectedCash ? "#16A34A" : "#DC2626" }}>{money(register.countedCash)}{register.countedCash !== t.expectedCash ? ` (${register.countedCash > t.expectedCash ? "+" : "−"}${money(Math.abs(register.countedCash - t.expectedCash))})` : ""}</span>
          </div>
        ) : null}
      </div>
      {register.notes ? <div style={{ fontSize: 13, color: "#374151" }}>Nota: {register.notes}</div> : null}
      {onClose ? <button type="button" onClick={onClose} style={{ ...bigBtn, background: "#DC2626", alignSelf: "flex-start", height: 42 }}>Cerrar caja</button> : null}
    </div>
  );
}

/* ── Abonos ── */

function Plans({ institutionId, plans, members, reload, notify }: { institutionId: string; plans: GymPlan[]; members: InstitutionMember[]; reload: () => Promise<void> | void; notify: (m: string) => void }) {
  const [editing, setEditing] = useState<GymPlan | "new" | null>(null);
  const count = (p: GymPlan) => members.filter((m) => (m.plan ?? "").trim().toLowerCase() === p.name.trim().toLowerCase()).length;
  const list = [...plans].sort((a, b) => Number(b.active) - Number(a.active) || a.price - b.price);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 13, color: "#64748B", flex: 1 }}>Los abonos que vende el gimnasio. Al cobrarle uno a un socio, queda anotado con ese abono.</span>
        <button type="button" style={{ ...bigBtn, height: 38 }} onClick={() => setEditing("new")}><Plus size={14} /> Nuevo abono</button>
      </div>
      {list.length === 0 ? <Empty text='Todavía no cargaste abonos. Creá el primero, por ejemplo "Plan 3 días" o "Pase libre".' /> : (
        <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 620 }}>
            <thead><tr>{["Abono", "Precio", "Días por semana", "Duración", "Socios", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} style={{ opacity: p.active ? 1 : 0.5 }}>
                  <td style={{ ...td, fontWeight: 600 }}>{p.name}{p.active ? "" : " (archivado)"}</td>
                  <td style={td}>{money(p.price)}</td>
                  <td style={td}>{p.daysPerWeek ? `${p.daysPerWeek} ${p.daysPerWeek === 1 ? "día" : "días"}` : "Libre"}</td>
                  <td style={td}>{p.durationDays === 30 ? "Mensual" : `${p.durationDays} días`}</td>
                  <td style={td}>{count(p)}</td>
                  <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                    <button type="button" aria-label="Editar abono" onClick={() => setEditing(p)} style={{ background: "none", border: 0, cursor: "pointer", lineHeight: 0, marginRight: 10 }}><Pencil size={14} color="#64748B" /></button>
                    <button type="button" onClick={() => void archivePlan(p.id, !p.active).then(() => { notify(p.active ? "Abono archivado" : "Abono reactivado"); void reload(); })} style={{ fontSize: 12, color: p.active ? "#94A3B8" : BLUE, background: "none", border: 0, cursor: "pointer" }}>{p.active ? "Archivar" : "Reactivar"}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing ? (
        <PlanModal initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSave={async (v) => {
          await savePlan(institutionId, v, editing === "new" ? undefined : editing.id);
          setEditing(null);
          notify(editing === "new" ? "Abono creado" : "Abono guardado");
          void reload();
        }} />
      ) : null}
    </div>
  );
}

function PlanModal({ initial, onClose, onSave }: { initial: GymPlan | null; onClose: () => void; onSave: (v: { name: string; price: number; daysPerWeek: number | null; durationDays: number }) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [days, setDays] = useState<number | null>(initial?.daysPerWeek ?? null);
  const [duration, setDuration] = useState(String(initial?.durationDays ?? 30));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal title={initial ? "Editar abono" : "Nuevo abono"} width={460} onClose={onClose} footer={<ModalFooter onCancel={onClose} ok={busy ? "Guardando…" : "Guardar"} disabled={busy || !name.trim() || parseMoney(price) <= 0} onOk={async () => {
      setBusy(true);
      try { await onSave({ name, price: parseMoney(price), daysPerWeek: days, durationDays: Math.max(1, Number(duration) || 30) }); } catch (e) { setErr(e instanceof Error ? e.message : "No se pudo guardar"); setBusy(false); }
    }} />}>
      <Field label="Nombre"><input autoFocus style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Plan 5 días" /></Field>
      <Field label="Precio"><MoneyInput value={price} onChange={setPrice} /></Field>
      <Field label="Días por semana">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[null, 1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button key={String(d)} type="button" onClick={() => setDays(d)} style={{ height: 34, minWidth: 40, padding: "0 10px", borderRadius: 8, fontSize: 13, cursor: "pointer", border: days === d ? "none" : "1px solid #E2E8F0", background: days === d ? "#111827" : "#FFF", color: days === d ? "#FFF" : "#374151" }}>{d === null ? "Libre" : d}</button>
          ))}
        </div>
      </Field>
      <Field label="Duración (días)"><input inputMode="numeric" style={{ ...inputStyle, width: 120 }} value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, ""))} /></Field>
      {err ? <span style={{ fontSize: 12, color: "#B91C1C" }}>{err}</span> : null}
    </Modal>
  );
}

/* ── Cajas anteriores ── */

function History({ registers, movements, onView }: { registers: CashRegister[]; movements: CashMovement[]; onView: (id: string) => void }) {
  const closed = registers.filter((r) => r.closedAt);
  if (!closed.length) return <Empty text="Todavía no cerraste ninguna caja." />;
  return (
    <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
        <thead><tr>{["Nº", "Abrió", "Cerró", "Ventas", "Gastos", "Efectivo esperado", "Contado", ""].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
        <tbody>
          {closed.map((r) => {
            const t = totalsFor(r, movements);
            const diff = r.countedCash === null ? null : r.countedCash - t.expectedCash;
            return (
              <tr key={r.id}>
                <td style={{ ...td, fontWeight: 600 }}>{r.number}</td>
                <td style={{ ...td, color: "#64748B", whiteSpace: "nowrap" }}>{fmtDay(r.openedAt)} {fmtTime(r.openedAt)}</td>
                <td style={{ ...td, color: "#64748B", whiteSpace: "nowrap" }}>{fmtDay(r.closedAt!)} {fmtTime(r.closedAt!)}</td>
                <td style={{ ...td, color: "#16A34A" }}>{money(t.sales)}</td>
                <td style={{ ...td, color: "#DC2626" }}>{money(t.expenses)}</td>
                <td style={td}>{money(t.expectedCash)}</td>
                <td style={td}>{r.countedCash === null ? "—" : money(r.countedCash)}{diff ? <span style={{ fontSize: 11, color: diff < 0 ? "#DC2626" : "#16A34A" }}> ({diff > 0 ? "+" : "−"}{money(Math.abs(diff))})</span> : null}</td>
                <td style={{ ...td, textAlign: "right" }}><button type="button" onClick={() => onView(r.id)} style={{ fontSize: 12, fontWeight: 600, color: BLUE, background: "none", border: 0, cursor: "pointer" }}>Ver</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Shared bits ── */

function MoneyInput({ value, onChange, autoFocus = false }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div style={{ position: "relative" }}>
      <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: "#94A3B8" }}>$</span>
      <input inputMode="decimal" autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" style={{ ...inputStyle, paddingLeft: 26 }} />
    </div>
  );
}

function MethodPicker({ value, onChange }: { value: CashMethod; onChange: (m: CashMethod) => void }) {
  return (
    <div style={{ display: "flex", gap: 6 }}>
      {METHODS.map((m) => (
        <button key={m} type="button" onClick={() => onChange(m)} style={{ flex: 1, height: 40, borderRadius: 10, fontSize: 12.5, cursor: "pointer", fontWeight: value === m ? 600 : 500, border: value === m ? "none" : "1px solid #E2E8F0", background: value === m ? "#111827" : "#FFF", color: value === m ? "#FFF" : "#374151", padding: "0 6px" }}>{METHOD_LABEL[m]}</button>
      ))}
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
      <span style={{ fontSize: 12, color: "#94A3B8" }}>Después de cerrarla no se pueden cargar ni anular comprobantes. Para seguir, abrí una nueva.</span>
      {err ? <span style={{ fontSize: 12, color: "#B91C1C" }}>{err}</span> : null}
    </Modal>
  );
}

const TITLES: Record<CashKind, string> = { sale: "Nueva venta", expense: "Nuevo gasto", in: "Movimiento de efectivo", out: "Movimiento de efectivo" };

export function MovementModal({ kind: initialKind, members, plans = [], presetMember, onClose, onSave, note }: {
  kind: CashKind;
  members: InstitutionMember[];
  plans?: GymPlan[];
  presetMember?: InstitutionMember | null;
  onClose: () => void;
  onSave: (m: { kind: CashKind; method: CashMethod; amount: number; description: string; memberId: string | null; planId: string | null }) => Promise<void>;
  note?: string;
}) {
  const [kind, setKind] = useState<CashKind>(initialKind);
  const [memberId, setMemberId] = useState<string>(presetMember?.id ?? "");
  const presetPlan = presetMember?.plan ? plans.find((p) => p.name.trim().toLowerCase() === presetMember.plan!.trim().toLowerCase()) ?? null : null;
  const [planId, setPlanId] = useState<string>(initialKind === "sale" ? presetPlan?.id ?? "" : "");
  const priceOf = (m: InstitutionMember | null) => (m?.planAmount ? String(m.planAmount / 100) : "");
  const [description, setDescription] = useState(initialKind === "sale" && presetMember ? presetPlan?.name ?? `Abono ${presetMember.plan ?? ""}`.trim() : "");
  const [amount, setAmount] = useState(initialKind === "sale" ? (presetPlan ? String(presetPlan.price) : priceOf(presetMember ?? null)) : "");
  const [method, setMethod] = useState<CashMethod>("cash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cashMove = kind === "in" || kind === "out";
  const value = parseMoney(amount);
  const memberOptions = [...(presetMember && !members.some((m) => m.id === presetMember.id) ? [presetMember] : []), ...members];

  const pickPlan = (id: string) => {
    setPlanId(id);
    const p = plans.find((x) => x.id === id);
    if (p) { setAmount(String(p.price)); setDescription(p.name); }
  };

  return (
    <Modal title={TITLES[kind]} width={480} onClose={onClose} footer={<ModalFooter onCancel={onClose} ok={busy ? "Guardando…" : "Guardar"} disabled={busy || value <= 0} onOk={async () => {
      setBusy(true);
      try {
        await onSave({
          kind, method: cashMove ? "cash" : method, amount: value,
          description: description.trim() || (kind === "sale" ? "Venta" : kind === "expense" ? "Gasto" : kind === "in" ? "Ingreso de efectivo" : "Retiro de efectivo"),
          memberId: kind === "sale" && memberId ? memberId : null,
          planId: kind === "sale" && planId ? planId : null,
        });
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
        <>
          <Field label="Cliente">
            <Dropdown value={memberId} onChange={setMemberId} placeholder="Sin socio (venta suelta)" options={[{ value: "", label: "Sin socio (venta suelta)" }, ...memberOptions.map((m) => ({ value: m.id, label: m.fullName }))]} />
          </Field>
          {plans.length ? (
            <Field label="Abono">
              <Dropdown value={planId} onChange={pickPlan} placeholder="Otro concepto" options={[{ value: "", label: "Otro concepto" }, ...plans.map((p) => ({ value: p.id, label: `${p.name} · ${money(p.price)}` }))]} />
            </Field>
          ) : null}
        </>
      ) : null}
      <Field label={kind === "sale" ? "Detalle" : kind === "expense" ? "En qué se gastó" : "Motivo"}>
        <input style={inputStyle} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind === "sale" ? "Ej. pase diario, agua, remera" : kind === "expense" ? "Ej. limpieza, insumos, luz" : "Ej. cambio para el día, depósito al banco"} />
      </Field>
      <Field label="Importe"><MoneyInput value={amount} onChange={setAmount} autoFocus={!presetMember} /></Field>
      {!cashMove ? <Field label="Medio de pago"><MethodPicker value={method} onChange={setMethod} /></Field> : null}
      {kind === "sale" && planId && memberId ? <span style={{ fontSize: 12, color: "#94A3B8" }}>El socio queda con este abono.</span> : null}
      {err ? <span style={{ fontSize: 12, color: "#B91C1C" }}>{err}</span> : null}
    </Modal>
  );
}
