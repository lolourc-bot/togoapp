import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side truth for an institution's plan tier: its mode and how many members and coaches it really has.
 * Billing syncs use this instead of the counts sent by the browser, which anyone could alter to pay a lower tier.
 */
export async function realInstitutionCounts(admin: SupabaseClient, institutionId: string) {
  const [{ data: inst }, { count: memberCount }, { count: coachCount }] = await Promise.all([
    admin.from("institutions").select("mode").eq("id", institutionId).maybeSingle(),
    admin.from("institution_members").select("id", { count: "exact", head: true }).eq("institution_id", institutionId),
    admin.from("institution_coaches").select("id", { count: "exact", head: true }).eq("institution_id", institutionId),
  ]);
  return {
    mode: (inst?.mode === "club" ? "club" : "gym") as "club" | "gym",
    memberCount: memberCount ?? 0,
    coachCount: coachCount ?? 0,
  };
}
