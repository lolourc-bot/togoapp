/** Supabase Auth answers in English; this turns its usual messages into Spanish for the sign-in screens. */
const MAP: [RegExp, string][] = [
  [/invalid login credentials/i, "El mail o la contraseña no son correctos."],
  [/email not confirmed/i, "Todavía no confirmaste tu mail. Revisá tu casilla (y el spam)."],
  [/user already registered|already been registered|already exists/i, "Ese mail ya tiene cuenta: ingresá o tocá “¿Olvidaste tu contraseña?”."],
  [/password should be at least|password is too short/i, "La contraseña tiene que tener al menos 6 caracteres."],
  [/new password should be different/i, "La contraseña nueva tiene que ser distinta de la anterior."],
  [/unable to validate email|invalid email|email address .* is invalid/i, "Ese mail no es válido."],
  [/rate limit|too many requests|security purposes/i, "Hiciste muchos intentos seguidos. Esperá un minuto y probá de nuevo."],
  [/user not found/i, "No encontramos una cuenta con ese mail."],
  [/signups not allowed|signup is disabled/i, "Por ahora no se pueden crear cuentas nuevas."],
  [/network|failed to fetch|load failed/i, "No hay conexión. Revisá tu internet y probá de nuevo."],
  [/token has expired|otp_expired|link is invalid or has expired/i, "El link venció. Pedí uno nuevo."],
];

export function authErrorEs(message: string | null | undefined): string {
  const m = message ?? "";
  for (const [re, es] of MAP) if (re.test(m)) return es;
  return "No pudimos completar el ingreso. Probá de nuevo.";
}
