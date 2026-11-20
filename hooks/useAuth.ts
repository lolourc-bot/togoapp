import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";
import { claimInstitutionCoach } from "@/lib/coach-scope";

/** Once per login: link the account to a gym/club coach record with the same email (see claim_institution_coach). */
const claimed = new Set<string>();
function claimOnce(user: User | null) {
  if (!user || claimed.has(user.id)) return;
  claimed.add(user.id);
  void claimInstitutionCoach();
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      claimOnce(session?.user ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      claimOnce(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = (email: string, password: string) =>
    supabase.auth.signInWithPassword({ email, password });

  const signUp = (email: string, password: string, fullName: string) =>
    supabase.auth.signUp({ email, password, options: { data: { full_name: fullName, role: "coach" } } });

  const signOut = () => supabase.auth.signOut();

  return { user, loading, signIn, signUp, signOut };
}
