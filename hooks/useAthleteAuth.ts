import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type AuthedAthlete = {
  id: string;
  full_name: string;
  coach_id: string;
  /** Set for gym/club athletes (migration 0050). */
  institution_id?: string | null;
};

export function useAthleteAuth() {
  const [athlete, setAthlete] = useState<AuthedAthlete | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const resolve = async (userId: string | undefined) => {
      if (!userId) {
        if (!cancelled) { setAthlete(null); setLoading(false); }
        return;
      }
      // A person can have more than one athletes row (one per coach, e.g. after accepting
      // a marketplace request from a second coach) — .maybeSingle() would throw on >1 row.
      const { data } = await supabase
        .from("athletes")
        // "*" so the optional institution_id doesn't break the query while a migration is pending.
        .select("*")
        .eq("auth_user_id", userId)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      const row = data as (AuthedAthlete & Record<string, unknown>) | null;
      const next: AuthedAthlete | null = row
        ? { id: row.id, full_name: row.full_name, coach_id: row.coach_id, institution_id: (row.institution_id as string | null | undefined) ?? null }
        : null;
      if (!cancelled) { setAthlete(next); setLoading(false); }
    };

    supabase.auth.getSession().then(({ data: { session } }) => resolve(session?.user.id));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setLoading(true);
      resolve(session?.user.id);
    });

    return () => { cancelled = true; subscription.unsubscribe(); };
  }, []);

  return { athlete, loading };
}
