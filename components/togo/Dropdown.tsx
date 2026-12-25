import { Children, Fragment, isValidElement, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Search } from "@/components/togo/icons";

/**
 * The app's own dropdown, instead of the browser's <select>: the system list is drawn by the OS, so it doesn't show
 * when sharing the screen and looks like the computer's, not TOGO's. Optional "+ Agregar nuevo" to type a new value.
 */
export type DropdownOption = string | { value: string; label: string };

const valueOf = (o: DropdownOption) => (typeof o === "string" ? o : o.value);
const labelOf = (o: DropdownOption) => (typeof o === "string" ? o : o.label);

export function Dropdown({
  value,
  options,
  onChange,
  placeholder = "Seleccionar…",
  ariaLabel,
  addLabel,
  height = 40,
  fontSize = 14,
  display,
  style,
  id,
  multiple = false,
}: {
  /** Several values, saved together as "A, B" (e.g. an exercise's equipment). The list stays open while picking. */
  multiple?: boolean;
  value: string;
  options: DropdownOption[];
  onChange: (v: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  /** Shows "+ {addLabel}" at the end: the coach types a new value. */
  addLabel?: string;
  height?: number;
  fontSize?: number;
  /** What the closed button shows (defaults to the option's label). */
  display?: string;
  style?: React.CSSProperties;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    // Opens below what you clicked. Only when the field can't move up (e.g. a bar pinned to the bottom of the screen)
    // and there's clearly more room above does it open upwards, so the list never runs off the screen.
    const below = window.innerHeight - r.bottom, above = r.top;
    const up = below < 220 && above > below;
    setRect({ left: r.left, top: up ? r.top : r.bottom + 4, width: Math.max(r.width, 180), up });
  };
  useLayoutEffect(() => {
    if (!open) return;
    // Opens downwards always: if there's little room below, bring the field up first so the list fits.
    const r = btn.current?.getBoundingClientRect();
    if (r && window.innerHeight - r.bottom < 260) {
      btn.current?.scrollIntoView({ block: "center" });
      requestAnimationFrame(place);
    } else place();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => { if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const reflow = (e: Event) => { if (pop.current && e.target instanceof Node && pop.current.contains(e.target)) return; place(); };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", reflow, true);
    window.addEventListener("resize", reflow);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", reflow, true);
      window.removeEventListener("resize", reflow);
    };
  }, [open]);

  const close = () => { setOpen(false); setQuery(""); setAdding(false); setDraft(""); };
  const chosen = multiple ? value.split(/\s*,\s*/).filter(Boolean) : [];
  const pick = (v: string) => {
    if (!multiple) { onChange(v); close(); return; }
    const has = chosen.some((c) => c.toLowerCase() === v.toLowerCase());
    onChange((has ? chosen.filter((c) => c.toLowerCase() !== v.toLowerCase()) : [...chosen, v]).join(", "));
    setAdding(false);
    setDraft("");
  };
  const current = options.find((o) => valueOf(o) === value);
  const shownLabel = display ?? (multiple ? chosen.join(", ") : current ? labelOf(current) : value);
  const searchable = options.length > 10;
  const q = query.trim().toLowerCase();
  const list = q ? options.filter((o) => labelOf(o).toLowerCase().includes(q)) : options;
  const saveNew = () => { const v = draft.trim(); if (v) pick(v); };

  return (
    <>
      <button
        ref={btn}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
        style={{
          display: "flex", alignItems: "center", gap: 8, width: "100%", height, padding: "0 12px", borderRadius: 10,
          border: `1px solid ${open ? "#94A3B8" : "#E2E8F0"}`, background: "#FFFFFF", cursor: "pointer", fontSize, textAlign: "left",
          color: value ? "#111827" : "#94A3B8", boxSizing: "border-box", ...style,
        }}
      >
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value || display ? shownLabel : placeholder}</span>
        <ChevronDown size={13} color="#94A3B8" />
      </button>
      {open && rect ? createPortal(
        <div
          ref={pop}
          onMouseDown={(e) => e.stopPropagation()}
          role="listbox"
          style={{
            position: "fixed", left: Math.min(rect.left, window.innerWidth - rect.width - 8), width: rect.width, zIndex: 1000,
            ...(rect.up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.top }),
            background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, boxShadow: "0 12px 32px rgba(15,23,42,.14)",
            padding: 4, display: "flex", flexDirection: "column", maxHeight: rect.up ? Math.min(320, rect.top - 12) : Math.max(130, Math.min(320, window.innerHeight - rect.top - 12)),
          }}
        >
          {searchable ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", borderBottom: "1px solid #F1F5F9", marginBottom: 4 }}>
              <Search size={13} color="#94A3B8" />
              <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar…" style={{ flex: 1, minWidth: 0, border: 0, outline: "none", fontSize: 13, background: "transparent" }} />
            </div>
          ) : null}
          <div style={{ overflowY: "auto", minHeight: 0 }}>
            {[...list, ...(multiple ? chosen.filter((c) => !options.some((o) => valueOf(o).toLowerCase() === c.toLowerCase())).filter((c) => !q || c.toLowerCase().includes(q)) : [])].map((o) => {
              const v = valueOf(o);
              const on = multiple ? chosen.some((c) => c.toLowerCase() === v.toLowerCase()) : v === value;
              return (
                <button
                  key={v}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => pick(v)}
                  className="hover:bg-slate-50"
                  style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "8px 10px", border: 0, background: on ? "#F1F5F9" : "transparent", borderRadius: 8, fontSize: 13, color: "#111827", cursor: "pointer", textAlign: "left", fontWeight: on ? 600 : 400 }}
                >
                  <span style={{ flex: 1, minWidth: 0 }}>{labelOf(o)}</span>
                  {on ? <Check size={13} color="#0272B7" /> : null}
                </button>
              );
            })}
            {list.length === 0 ? <div style={{ padding: "8px 10px", fontSize: 12, color: "#94A3B8" }}>Sin resultados</div> : null}
          </div>
          {addLabel ? (
            <div style={{ borderTop: "1px solid #F1F5F9", marginTop: 4, paddingTop: 4 }}>
              {adding ? (
                <div style={{ display: "flex", gap: 6, padding: 4 }}>
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveNew(); } }}
                    placeholder="Escribí el nuevo"
                    style={{ flex: 1, minWidth: 0, height: 32, border: "1px solid #E2E8F0", borderRadius: 8, padding: "0 8px", fontSize: 13, outline: "none" }}
                  />
                  <button type="button" onClick={saveNew} disabled={!draft.trim()} style={{ height: 32, padding: "0 10px", borderRadius: 8, border: 0, background: draft.trim() ? "#111827" : "#CBD5E1", color: "#FFF", fontSize: 12, fontWeight: 600, cursor: draft.trim() ? "pointer" : "default" }}>Agregar</button>
                </div>
              ) : (
                <button type="button" title={addLabel} onClick={() => { setAdding(true); setDraft(query); }} className="hover:bg-slate-50" style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 6, width: "100%", padding: "8px 10px", border: 0, background: "transparent", borderRadius: 8, fontSize: 13, color: "#0272B7", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", textAlign: "left" }}>
                  <Plus size={13} /> Agregar
                </button>
              )}
            </div>
          ) : null}
        </div>,
        document.body,
      ) : null}
    </>
  );
}

/**
 * Drop-in replacement for a <select> with <option> children (same value / onChange(e.target.value) / style), drawn
 * by the app instead of the browser, so it shows when sharing the screen and looks like TOGO everywhere.
 */
type OptionEl = React.ReactElement<{ value?: string | number; children?: React.ReactNode; disabled?: boolean }>;

const textOf = (n: React.ReactNode): string =>
  typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textOf).join("") : isValidElement<{ children?: React.ReactNode }>(n) ? textOf(n.props.children) : "";

export function Select({
  value,
  onChange,
  children,
  style,
  disabled,
  id,
  className,
  "aria-label": ariaLabel,
  title: _title,
  addLabel,
  multiple = false,
}: {
  /** Pick several options (saved as "A, B"). */
  multiple?: boolean;
  /** "+ {addLabel}": type a new value right in the list (patterns, equipment…). */
  addLabel?: string;
  value?: string | number | null;
  onChange?: (e: { target: { value: string }; currentTarget: { value: string } }) => void;
  children?: React.ReactNode;
  style?: React.CSSProperties;
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
  title?: string;
}) {
  const opts: { value: string; label: string; disabled: boolean }[] = [];
  const walk = (nodes: React.ReactNode) => Children.forEach(nodes, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === Fragment) { walk((c.props as { children?: React.ReactNode }).children); return; }
    const o = c as OptionEl;
    const label = textOf(o.props.children);
    opts.push({ value: o.props.value !== undefined ? String(o.props.value) : label, label, disabled: !!o.props.disabled });
  });
  walk(children);
  const v = value === null || value === undefined ? "" : String(value);
  const current = opts.find((o) => o.value === v);
  const placeholder = opts.find((o) => o.disabled && o.value === "")?.label ?? "Seleccionar…";
  // A bare select (no box, e.g. the language picker in the header) stays bare.
  const bare = !style && /bg-transparent/.test(className ?? "");
  const s: React.CSSProperties = style ?? (bare ? { border: "none", background: "transparent", height: 30, fontSize: 14, padding: "0 4px", fontWeight: 500, color: "#011726" } : {});
  const fontSize = typeof s.fontSize === "number" ? s.fontSize : 14;
  const height = typeof s.height === "number" ? s.height : fontSize <= 12 ? 32 : fontSize <= 13 ? 36 : 40;
  // Like the browser's select: as wide as its longest option when nothing sets the width.
  const longest = Math.min(32, opts.reduce((m, o) => Math.max(m, o.label.length), placeholder.length));
  const intrinsic = `calc(${(longest * 0.58).toFixed(1)}em + 40px)`;
  const sized = s.width !== undefined || s.flex !== undefined;
  // Keep the select's own look (width, border, background…) on the button.
  const { appearance: _a, WebkitAppearance: _w, cursor: _c, ...btnStyle } = s as React.CSSProperties & { WebkitAppearance?: string };
  if (disabled) {
    return (
      <div id={id} aria-label={ariaLabel} style={{ display: "flex", alignItems: "center", height, padding: "0 12px", borderRadius: 10, border: "1px solid #E2E8F0", background: "#F8FAFC", color: "#94A3B8", fontSize, boxSizing: "border-box", ...btnStyle, opacity: 0.8, cursor: "not-allowed" }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{current?.label ?? placeholder}</span>
      </div>
    );
  }
  return (
    <span style={{ display: s.width === "100%" || s.flex !== undefined ? "block" : "inline-block", width: sized ? s.width : intrinsic, flex: s.flex, maxWidth: s.maxWidth ?? "100%", minWidth: s.minWidth ?? 0, fontSize, verticalAlign: "middle", marginTop: s.marginTop, marginBottom: s.marginBottom }}>
      <Dropdown
        {...(id ? { id } : {})}
        {...(ariaLabel ? { ariaLabel } : {})}
        value={v}
        display={current?.label ?? v}
        placeholder={placeholder}
        options={opts.filter((o) => !(o.disabled && o.value === "")).map((o) => ({ value: o.value, label: o.label }))}
        onChange={(nv) => onChange?.({ target: { value: nv }, currentTarget: { value: nv } })}
        height={height}
        fontSize={fontSize}
        {...(addLabel ? { addLabel } : {})}
        multiple={multiple}
        style={{ ...btnStyle, width: "100%", height, flex: undefined, maxWidth: undefined, minWidth: undefined, marginTop: undefined, marginBottom: undefined, color: current || v ? (btnStyle.color ?? "#111827") : "#94A3B8" }}
      />
    </span>
  );
}
