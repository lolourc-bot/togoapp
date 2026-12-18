import { supabase } from "@/lib/supabase";

/**
 * Coaches who share one private library (table library_partners, migration 0079): each sees and edits the others'
 * own exercises, saved blocks and Lab sessions. Returns the coach plus their partners; just the coach if none (or if
 * the migration isn't applied yet).
 */
let cache: { coachId: string; ids: string[] } | null = null;

export async function libraryCoachIds(coachId: string): Promise<string[]> {
  if (cache?.coachId === coachId) return cache.ids;
  const { data, error } = await supabase.rpc("my_library_coaches");
  const others = !error && Array.isArray(data) ? (data as unknown[]).map(String).filter((id) => id && id !== coachId) : [];
  const ids = [coachId, ...others];
  cache = { coachId, ids };
  return ids;
}
