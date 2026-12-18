import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { saveMyName } from "@/lib/my-name";

/**
 * "Tu nombre": the signed-in person changes their name and surname. It updates everywhere it shows (their profile and
 * what coaches, clubs and gyms see). `onSaved` lets the screen refresh what it displays.
 */
export function MyNameEditor({ initial, onSaved }: { initial?: string; onSaved?: (name: string) => void }) {
  const [name, setName] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initial !== undefined) { setName(initial); setSaved(initial); return; }
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return;
      const { data } = await supabase.from("profiles").select("full_name").eq("id", session.user.id).maybeSingle();
      const v = (data?.full_name as string | null) ?? "";
      setName(v);
      setSaved(v);
    });
  }, [initial]);

  const save = async () => {
    setBusy(true);
    try {
      const v = await saveMyName(name);
      setName(v);
      setSaved(v);
      onSaved?.(v);
      toast.success("Nombre actualizado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar el nombre");
    } finally {
      setBusy(false);
    }
  };

  const changed = name.trim() !== saved.trim() && name.trim().length >= 2;

  return (
    <div className="flex flex-col" style={{ gap: 6 }}>
      <label htmlFor="my-name" style={{ fontSize: 13, fontWeight: 500, color: "#374151" }}>Nombre y apellido</label>
      <div className="flex items-center" style={{ gap: 8 }}>
        <input
          id="my-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && changed) void save(); }}
          placeholder="Ej. Pablo Ferreyra"
          autoComplete="name"
          style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 10, border: "1px solid #E2E8F0", background: "#FFFFFF", padding: "0 12px", fontSize: 15, color: "#111827", outline: "none" }}
        />
        <button
          type="button"
          onClick={() => void save()}
          disabled={!changed || busy}
          style={{ height: 44, padding: "0 16px", borderRadius: 10, border: 0, background: "#0272B7", color: "#FFFFFF", fontSize: 14, fontWeight: 600, cursor: changed ? "pointer" : "default", opacity: changed && !busy ? 1 : 0.4 }}
        >
          {busy ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
