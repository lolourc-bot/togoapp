import { useMemo, useState } from "react";
import { Select } from "@/components/togo/Dropdown";
import { toast } from "sonner";
import { AlertTriangle, X } from "@/components/togo/icons";
import {
  FAT_EQUATIONS,
  GROUP_LABEL,
  SITES,
  EQUATION_SITES,
  computeIsak,
  fmt1,
  needsThird,
  outOfRange,
  siteValue,
  somatotypeCategory,
  tolerancePct,
  type FatEquation,
  type Sex,
  type SiteGroup,
  type SiteKey,
  type Takes,
} from "@/lib/isak";
import { addIsakMeasurement, type IsakRaw } from "@/lib/nutrition";

/**
 * "Medición completa (ISAK)": perfil restringido, dos tomas por sitio (tercera solo si hace falta), y el resultado
 * en vivo abajo. Se guardan las tomas crudas y el resultado.
 */

const input: React.CSSProperties = { height: 34, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 8px", fontSize: 13, color: "#111827", background: "#FFF", outline: "none", width: "100%", textAlign: "right" };
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const parse = (s: string | undefined) => (s && s.trim() ? Number(s.replace(",", ".")) : null);

/** Supabase errors are plain objects ({ message, code }), not Error instances: turn them into something useful. */
export function saveErrorText(e: unknown): string {
  const err = e as { message?: string; code?: string } | null;
  const msg = err?.message ?? "";
  console.error("[measurement]", e);
  if (/column .*(protocol|isak|results)|schema cache/i.test(msg)) return "Falta aplicar la migración 0064 en Supabase.";
  if (err?.code === "42501" || /row-level security/i.test(msg)) return "No tenés permiso para cargar mediciones de este jugador (solo nutricionistas del club).";
  if (err?.code === "23514" || /check constraint/i.test(msg)) return "Algún valor está fuera de rango (por ejemplo la talla va en cm y el peso en kg).";
  return msg ? `No se pudo guardar: ${msg}` : "No se pudo guardar.";
}

export function IsakForm({ athleteId, athleteName, defaultAge, previous, onClose, onSaved }: {
  athleteId: string;
  athleteName?: string | undefined;
  defaultAge: number | null;
  /** Last ISAK measurement: keeps sex and equation from one time to the next. */
  previous: IsakRaw | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [date, setDate] = useState(todayIso());
  const [sex, setSex] = useState<Sex | null>(previous?.sex ?? null);
  const [age, setAge] = useState(defaultAge != null ? String(defaultAge) : previous?.age != null ? String(previous.age) : "");
  const [equation, setEquation] = useState<FatEquation>(previous?.equation ?? "yuhasz");
  const [text, setText] = useState<Partial<Record<SiteKey, string[]>>>({});
  // Only what the chosen equation needs; "perfil completo" adds the rest (somatotype, girths, breadths).
  const [full, setFull] = useState(true);
  const visible = useMemo(() => new Set<SiteKey>(full ? SITES.map((s) => s.key) : EQUATION_SITES[equation]), [full, equation]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const takes: Takes = useMemo(() => {
    const t: Takes = {};
    for (const [k, arr] of Object.entries(text) as [SiteKey, string[]][]) if (visible.has(k)) t[k] = arr.map(parse);
    return t;
  }, [text, visible]);
  const ageNum = parse(age);
  const res = useMemo(() => computeIsak(takes, sex, ageNum, equation), [takes, sex, ageNum, equation]);

  const setTake = (k: SiteKey, i: number, v: string) =>
    setText((t) => {
      const arr = [...(t[k] ?? ["", "", ""])];
      arr[i] = v.replace(/[^\d.,]/g, "");
      return { ...t, [k]: arr };
    });

  const shown = SITES.filter((s) => visible.has(s.key));
  const pending = shown.filter((s) => needsThird(s.key, takes[s.key]) && (takes[s.key]?.[2] == null));
  const odd = shown.filter((s) => outOfRange(s.key, siteValue(s.key, takes[s.key])));
  const anyValue = Object.keys(res.values).length > 0;
  const needsSex = !sex;
  const faulknerWoman = equation === "faulkner" && sex === "f";
  const needsAge = equation === "durnin" && ageNum == null;

  const save = async () => {
    setSaving(true);
    try {
      const clean: Takes = {};
      for (const [k, arr] of Object.entries(takes) as [SiteKey, (number | null)[]][]) if (arr.some((v) => v != null)) clean[k] = arr;
      await addIsakMeasurement(athleteId, { measuredAt: date, notes: notes.trim() || null, raw: { sex, age: ageNum, equation, takes: clean }, results: res });
      toast.success("Medición ISAK guardada");
      onSaved();
    } catch (e) {
      toast.error(saveErrorText(e));
    } finally {
      setSaving(false);
    }
  };

  const groups: SiteGroup[] = ["basicas", "pliegues", "perimetros", "diametros"];
  const eqHint = FAT_EQUATIONS.find((e) => e.key === equation)!.hint;

  return (
    <div className="fixed inset-0 flex items-center justify-center p-3" style={{ background: "rgba(15,23,42,0.35)", zIndex: 70 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[calc(100dvh-24px)] flex-col overflow-hidden" style={{ width: 640, maxWidth: "100%", background: "#FFF", borderRadius: 16, boxShadow: "0 8px 32px rgba(0,0,0,0.12)" }}>
        <div className="flex items-center" style={{ padding: "14px 18px", borderBottom: "1px solid #E2E8F0" }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "#111827" }}>Medición completa · ISAK</span>
            <span style={{ display: "block", fontSize: 12, color: "#94A3B8" }}>{athleteName ? `${athleteName} · ` : ""}Perfil restringido. Dos tomas por sitio; si difieren de más, te pedimos una tercera.</span>
          </span>
          <button type="button" aria-label="Cerrar" onClick={onClose}><X size={18} color="#94A3B8" /></button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "12px 18px" }}>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, marginBottom: 6 }}>
            <label style={{ fontSize: 11, color: "#64748B" }}>Fecha<input type="date" style={{ ...input, textAlign: "left", marginTop: 4 }} value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <div style={{ fontSize: 11, color: "#64748B" }}>
              Sexo
              <div className="flex" style={{ gap: 6, marginTop: 4 }}>
                {(["m", "f"] as Sex[]).map((s) => (
                  <button key={s} type="button" onClick={() => setSex(s)} style={{ flex: 1, height: 34, borderRadius: 8, fontSize: 12.5, cursor: "pointer", border: `1px solid ${sex === s ? "#0272B7" : "#E2E8F0"}`, background: sex === s ? "#E8F3FA" : "#FFF", color: sex === s ? "#0272B7" : "#475569" }}>
                    {s === "m" ? "Masculino" : "Femenino"}
                  </button>
                ))}
              </div>
            </div>
            <label style={{ fontSize: 11, color: "#64748B" }}>Edad<input inputMode="numeric" style={{ ...input, marginTop: 4 }} value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ""))} /></label>
            <label style={{ fontSize: 11, color: "#64748B" }}>
              % grasa con
              <Select style={{ ...input, textAlign: "left", marginTop: 4 }} value={equation} onChange={(e) => setEquation(e.target.value as FatEquation)}>
                {FAT_EQUATIONS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
              </Select>
            </label>
          </div>
          <p style={{ fontSize: 11, color: "#94A3B8", marginBottom: 8 }}>{eqHint}</p>
          <label className="flex items-center" style={{ gap: 8, fontSize: 12.5, color: "#374151", cursor: "pointer", padding: "8px 10px", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8 }}>
            <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
            <span>
              <b>Perfil completo</b>
              <span style={{ color: "#64748B" }}> · suma todos los pliegues, perímetros y diámetros para el somatotipo y el perfil de pliegues</span>
            </span>
          </label>

          {groups.filter((g) => shown.some((s) => s.group === g)).map((g) => (
            <div key={g} style={{ marginTop: 12 }}>
              <div className="grid items-end" style={{ gridTemplateColumns: "minmax(0, 1fr) 64px 64px 64px 56px", gap: 6, fontSize: 10.5, color: "#94A3B8", fontWeight: 600, paddingBottom: 4, borderBottom: "1px solid #F1F5F9" }}>
                <span style={{ fontSize: 12, color: "#111827", fontWeight: 700 }}>{GROUP_LABEL[g]}</span>
                <span style={{ textAlign: "right" }}>Toma 1</span>
                <span style={{ textAlign: "right" }}>Toma 2</span>
                <span style={{ textAlign: "right" }}>Toma 3</span>
                <span style={{ textAlign: "right" }}>Valor</span>
              </div>
              {shown.filter((s) => s.group === g).map((s) => {
                const t = text[s.key] ?? ["", "", ""];
                const third = needsThird(s.key, takes[s.key]);
                const v = siteValue(s.key, takes[s.key]);
                const bad = outOfRange(s.key, v);
                return (
                  <div key={s.key} className="grid items-center" style={{ gridTemplateColumns: "minmax(0, 1fr) 64px 64px 64px 56px", gap: 6, padding: "4px 0" }}>
                    <span style={{ fontSize: 12.5, color: "#374151", minWidth: 0 }}>
                      {s.label} <span style={{ color: "#94A3B8", fontSize: 11 }}>({s.unit})</span>
                    </span>
                    {[0, 1, 2].map((i) => (
                      i < 2 || third || (t[2] ?? "") !== "" ? (
                        <input
                          key={i}
                          inputMode="decimal"
                          aria-label={`${s.label}, toma ${i + 1}`}
                          style={{ ...input, borderColor: i === 2 && third && !t[2] ? "#F59E0B" : "#E2E8F0" }}
                          value={t[i] ?? ""}
                          onChange={(e) => setTake(s.key, i, e.target.value)}
                          placeholder={i === 2 ? "Falta" : ""}
                        />
                      ) : <span key={i} />
                    ))}
                    <span style={{ fontSize: 12.5, fontWeight: 600, textAlign: "right", color: bad ? "#B45309" : "#111827" }} title={bad ? `Fuera de lo esperable (${s.min}–${s.max} ${s.unit})` : undefined}>
                      {bad ? <AlertTriangle size={11} style={{ display: "inline", marginRight: 3, verticalAlign: -1 }} /> : null}
                      {fmt1(v, s.unit === "kg" ? 1 : s.unit === "mm" ? 1 : 1)}
                    </span>
                  </div>
                );
              })}
            </div>
          ))}

          <label style={{ fontSize: 11, color: "#64748B", display: "block", marginTop: 14 }}>
            Observaciones
            <input style={{ ...input, textAlign: "left", marginTop: 4 }} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Pretemporada, en ayunas" />
          </label>
        </div>

        <div style={{ borderTop: "1px solid #E2E8F0", padding: "10px 18px", background: "#F8FAFC" }}>
          <div className="flex" style={{ gap: 14, flexWrap: "wrap", fontSize: 12, color: "#475569", marginBottom: 8 }}>
            <span>Σ6 <b style={{ color: "#111827" }}>{fmt1(res.sum6)} mm</b></span>
            <span>Σ8 <b style={{ color: "#111827" }}>{fmt1(res.sum8)} mm</b></span>
            <span>% grasa <b style={{ color: "#111827" }}>{res.fatPct != null ? `${fmt1(res.fatPct)} %` : needsSex ? "elegí el sexo" : faulknerWoman ? "Faulkner es solo para hombres: elegí otra" : needsAge ? "poné la edad" : "—"}</b></span>
            {full ? <span>
              Somatotipo{" "}
              <b style={{ color: "#111827" }}>
                {res.somatotype ? `${fmt1(res.somatotype.endo)} – ${fmt1(res.somatotype.meso)} – ${fmt1(res.somatotype.ecto)} · ${somatotypeCategory(res.somatotype)}` : "—"}
              </b>
            </span> : null}
          </div>
          {pending.length ? (
            <p style={{ fontSize: 11.5, color: "#B45309", marginBottom: 8 }}>
              Falta la tercera toma en {pending.map((s) => s.label.toLowerCase()).join(", ")}: las dos primeras difieren más de {tolerancePct(pending[0]!.key)}%.
            </p>
          ) : null}
          {odd.length ? <p style={{ fontSize: 11.5, color: "#B45309", marginBottom: 8 }}>Revisá {odd.map((s) => `${s.label.toLowerCase()} (va en ${s.unit}, entre ${s.min} y ${s.max})`).join(", ")}: así no se puede guardar.</p> : null}
          {!anyValue ? <p style={{ fontSize: 11.5, color: "#94A3B8", marginBottom: 8 }}>Cargá al menos una medida para guardar.</p> : null}
          <div className="flex" style={{ gap: 8, justifyContent: "flex-end" }}>
            <button type="button" onClick={onClose} style={{ height: 36, padding: "0 14px", borderRadius: 9, border: "1px solid #E2E8F0", background: "#FFF", fontSize: 13, cursor: "pointer" }}>Cancelar</button>
            <button
              type="button"
              disabled={!anyValue || pending.length > 0 || odd.length > 0 || saving}
              onClick={save}
              style={{ height: 36, padding: "0 16px", borderRadius: 9, border: 0, background: "#111827", color: "#FFF", fontSize: 13, fontWeight: 600, cursor: "pointer", opacity: !anyValue || pending.length || odd.length ? 0.5 : 1 }}
            >
              {saving ? "Guardando…" : "Guardar medición"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
