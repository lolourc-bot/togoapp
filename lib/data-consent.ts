import { supabase } from "@/lib/supabase";

/**
 * Who in a club / gym sees what about an athlete. Shown on the consent screen the athlete accepts on first entry
 * (migration 0065) and in Términos y Privacidad. Keep it in line with the RLS rules: if a role gains access to
 * something, add it here and bump CONSENT_VERSION so everyone accepts again.
 */
export const CONSENT_VERSION = "2026-11";

export type RoleVisibility = { role: string; sees: string };

export const CLUB_VISIBILITY: RoleVisibility[] = [
  { role: "Entrenador/a de tu equipo", sees: "Tu ficha en el plantel (puesto y división), prácticas y asistencia, partidos y minutos, tu bienestar diario, tus lesiones y su evolución, y tus datos de nutrición. Puede escribirte por chat." },
  { role: "Preparador/a físico/a", sees: "Las rutinas y sesiones que te asigna y cómo las completás, tu carga de entrenamiento y esfuerzo, bienestar, lesiones, nutrición y partidos. Puede escribirte por chat." },
  { role: "Cuerpo médico (médicos/as, kinesiólogos/as)", sees: "Carga y ve tus lesiones, su evolución y el alta. También ve tus datos de nutrición y partidos." },
  { role: "Nutricionistas", sees: "Cargan y ven tus mediciones (peso, talla, pliegues, perímetros, diámetros, % de grasa, somatotipo) y tus pautas de alimentación y suplementación." },
  { role: "Administración del club (acceso total)", sees: "Tus datos de contacto, tu equipo y división, partidos, y —solo para leer— tus lesiones y tu nutrición." },
  { role: "Recepción", sees: "Tu nombre, mail, equipo y asistencia a prácticas." },
];

export const GYM_VISIBILITY: RoleVisibility[] = [
  { role: "Tu entrenador/a asignado/a", sees: "Tus sesiones y cómo las completás, tu progreso, tu bienestar diario y tus notas. Puede escribirte por chat." },
  { role: "Administración del gimnasio", sees: "Tus datos de contacto, tu plan y tus reservas de clases." },
  { role: "Recepción", sees: "Tus datos de contacto, tus reservas y tu asistencia a clases." },
];

export const visibilityFor = (mode: string | null | undefined) => (mode === "club" ? CLUB_VISIBILITY : GYM_VISIBILITY);

export type MyConsent = { needed: boolean; institutionName: string; mode: "club" | "gym" };

/** Whether the signed-in athlete still has to accept (member of an institution, no consent for this version). */
export async function fetchMyConsent(): Promise<MyConsent | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user.id;
  if (!uid) return null;
  const { data: rows } = await supabase.from("institution_members").select("*").eq("auth_user_id", uid);
  const members = (rows ?? []) as { institution_id: string; data_consent_version?: string | null }[];
  if (!members.length) return null;
  // Migration 0065 pending: the column doesn't come back at all, so don't lock the athlete out.
  if (!members.some((m) => "data_consent_version" in m)) return null;
  const pending = members.find((m) => m.data_consent_version !== CONSENT_VERSION);
  if (!pending) return null;
  const { data: inst } = await supabase.from("institutions").select("name, mode").eq("id", pending.institution_id).maybeSingle();
  const i = inst as { name?: string; mode?: string } | null;
  return { needed: true, institutionName: i?.name ?? "tu club", mode: i?.mode === "club" ? "club" : "gym" };
}

export async function acceptMyConsent(guardian: boolean) {
  const { error } = await supabase.rpc("accept_institution_data_consent", { p_version: CONSENT_VERSION, p_guardian: guardian });
  if (error) throw error;
}
