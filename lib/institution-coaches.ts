import { inviteeName } from "@/lib/invitee-name";
import { supabase } from "@/lib/supabase";

export type InstitutionCoachRole = "coach" | "pf";

export type InstitutionCoach = {
  id: string;
  fullName: string;
  email: string | null;
  specialty: string | null;
  role: InstitutionCoachRole;
  /** "active" once they created their TOGO coach account with this email (migration 0050). */
  status: "pending" | "active";
  /** How to name them: "m" Entrenador / Preparador físico, "f" Entrenadora / Preparadora física. */
  gender: "m" | "f" | null;
};

export const COACH_ROLE_LABEL: Record<InstitutionCoachRole, string> = { coach: "Entrenador/a", pf: "Preparador/a físico/a" };

/** "Entrenador", "Entrenadora", "Preparadora física"… (generic "/a" form when it isn't set). */
export function coachTitle(role: InstitutionCoachRole | string | null | undefined, gender: string | null | undefined): string {
  const pf = role === "pf";
  if (gender === "f") return pf ? "Preparadora física" : "Entrenadora";
  if (gender === "m") return pf ? "Preparador físico" : "Entrenador";
  return pf ? "Preparador/a físico/a" : "Entrenador/a";
}

type Row = { id: string; full_name: string; email: string | null; specialty: string | null; role?: string | null; status?: string | null; gender?: string | null };
const rowToCoach = (r: Row): InstitutionCoach => ({
  id: r.id,
  fullName: r.full_name,
  email: r.email,
  specialty: r.specialty,
  role: r.role === "pf" ? "pf" : "coach",
  status: r.status === "active" ? "active" : "pending",
  gender: r.gender === "f" ? "f" : r.gender === "m" ? "m" : null,
});

export async function fetchInstitutionCoaches(institutionId: string): Promise<InstitutionCoach[]> {
  // "*" so it keeps working whether or not migration 0050 (role/status) is applied.
  const { data, error } = await supabase
    .from("institution_coaches")
    .select("*")
    .eq("institution_id", institutionId)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return (data as Row[]).map(rowToCoach);
}

export async function createInstitutionCoach(
  institutionId: string,
  input: { fullName?: string | null; email: string | null; specialty: string | null; role: InstitutionCoachRole; gender: "m" | "f" | null },
): Promise<InstitutionCoach> {
  const { data, error } = await supabase
    .from("institution_coaches")
    .insert({ institution_id: institutionId, full_name: inviteeName(input.email, input.fullName), email: input.email, specialty: input.specialty, role: input.role, gender: input.gender })
    .select("*")
    .single();
  if (error) throw error;
  return rowToCoach(data as Row);
}

export async function updateInstitutionCoach(
  id: string,
  patch: { fullName?: string; email?: string | null; specialty?: string | null; role?: InstitutionCoachRole; gender?: "m" | "f" | null },
) {
  const { error } = await supabase
    .from("institution_coaches")
    .update({ full_name: patch.fullName, email: patch.email, specialty: patch.specialty, role: patch.role, gender: patch.gender })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteInstitutionCoach(id: string) {
  const { error } = await supabase.from("institution_coaches").delete().eq("id", id);
  if (error) throw error;
}
