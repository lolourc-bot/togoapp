import { supabase } from "@/lib/supabase";

/** "pablo ferreyra" → "Pablo Ferreyra" (only when typed all lowercase; otherwise it's kept as written). */
export function tidyName(raw: string): string {
  const v = raw.trim().replace(/\s+/g, " ");
  if (v !== v.toLowerCase()) return v;
  return v.replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/**
 * Changes the signed-in person's name everywhere it shows (database function set_my_name, migration 0080).
 * Falls back to the profile alone if the function isn't there yet. Returns the saved name.
 */
export async function saveMyName(raw: string): Promise<string> {
  const name = tidyName(raw);
  if (name.length < 2) throw new Error("Escribí tu nombre y apellido");
  const { error } = await supabase.rpc("set_my_name", { p_name: name });
  if (error) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Tu sesión venció");
    const { error: e2 } = await supabase.from("profiles").update({ full_name: name }).eq("id", session.user.id);
    if (e2) throw new Error("No se pudo guardar el nombre");
  }
  return name;
}
