/** TOGO's invitation email (HTML + plain text). Pure: no server imports, so it can be previewed anywhere. */

export const APP = () => (typeof process !== "undefined" && process.env["APP_URL"]) || "https://togo-training.com";
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Who invites (shown in the mail), as what, and where the button goes. */
export type InviteCtx = { inviter: string; who: string; place: "coach" | "club" | "gym"; role: string; landing: string; magic: boolean; staffToken?: string };

export function inviteHtml(email: string, ctx: InviteCtx, link: string): { subject: string; html: string; text: string } {
  const app = APP();
  const subject = ctx.place === "coach" ? `${ctx.inviter} te invitó a entrenar en TOGO` : `${ctx.inviter} te invitó a sumarte en TOGO`;
  const what =
    ctx.role === "atleta" ? "Vas a ver tus entrenamientos día a día, registrar lo que hacés y hablar con tu coach desde la app."
    : ctx.role === "jugador" ? "Vas a ver tus prácticas, partidos y entrenamientos, y avisar cómo llegás a cada uno."
    : ctx.role === "socio" ? "Vas a poder reservar clases, ver tu membresía y tus entrenamientos desde la app."
    : ctx.role === "entrenador" ? "Vas a planificar y seguir a tus atletas desde TOGO, con todo lo del club o gimnasio en un solo lugar."
    : "Vas a tener acceso a la gestión de la institución en TOGO, con los permisos que te dieron.";
  const linkNote = ctx.magic
    ? "El botón vence en 1 hora. Si venció, entrá a togo-training.com y tocá \"Crear cuenta\" con este mismo mail."
    : "Si el botón no abre, copiá este link en el navegador.";
  const steps = ctx.magic
    ? ["Tocá <b>Sumarme a TOGO</b>.", "Poné tu nombre y elegí una contraseña.", "Bajá la app <b>TOGO</b> en tu celular y entrá con este mail."]
    : ctx.role === "staff"
      ? ["Tocá <b>Aceptar invitación</b>.", "Creá tu cuenta o entrá con este mail.", "Listo: vas a ver la institución en TOGO."]
      : ["Tocá <b>Sumarme a TOGO</b>.", "Creá tu cuenta con este mail (es importante que sea el mismo).", "Listo: vas a ver el club o gimnasio en TOGO."];
  const button = ctx.role === "staff" ? "Aceptar invitación" : "Sumarme a TOGO";
  const font = "Montserrat,'Helvetica Neue',Arial,sans-serif";
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#EEF4F9;font-family:${font};color:#011726">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF4F9;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:20px;overflow:hidden;box-shadow:0 10px 30px rgba(2,114,183,.10)">
<tr><td style="background:#011726;padding:22px 28px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle"><img src="${app}/logo-togo.png" width="32" height="32" alt="" style="display:block;border-radius:8px"></td>
<td style="vertical-align:middle;padding-left:10px;font-size:17px;font-weight:600;letter-spacing:.06em;color:#FFFFFF">TOGO</td></tr></table></td></tr>
<tr><td style="padding:28px 28px 8px">
<p style="margin:0 0 6px;font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#0272B7">Tenés una invitación</p>
<h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:600;color:#011726">${esc(ctx.who)} te invitó a TOGO</h1>
<p style="margin:12px 0 0;font-size:14px;line-height:1.6;color:#475569">${what}</p>
</td></tr>
<tr><td style="padding:20px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F9FC;border-radius:14px">
${steps.map((s, i) => `<tr><td style="padding:${i === 0 ? 14 : 6}px 16px ${i === steps.length - 1 ? 14 : 6}px;font-size:14px;line-height:1.5;color:#011726"><span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:50%;background:#0272B7;color:#FFFFFF;font-size:12px;font-weight:600;margin-right:10px">${i + 1}</span>${s}</td></tr>`).join("")}
</table></td></tr>
<tr><td align="center" style="padding:22px 28px 6px">
<a href="${esc(link)}" style="display:inline-block;background:#0272B7;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:600;padding:14px 34px;border-radius:999px">${button}</a>
</td></tr>
<tr><td style="padding:8px 28px 24px;font-size:12px;line-height:1.6;color:#64748B;text-align:center">
Te invitaron con <b style="color:#011726">${esc(email)}</b>. ${linkNote}
</td></tr>
<tr><td style="border-top:1px solid #EEF2F6;padding:16px 28px;font-size:11.5px;line-height:1.6;color:#94A3B8;text-align:center">
Si no esperabas este mail, podés ignorarlo. ¿Dudas? Escribinos a togo.training@gmail.com
</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${ctx.who} te invitó a TOGO.\n\n${what}\n\n${steps.map((s, i) => `${i + 1}. ${s.replace(/<[^>]+>/g, "")}`).join("\n")}\n\n${button}: ${link}\n\nTe invitaron con ${email}. ${linkNote}\n\nTOGO · togo.training@gmail.com`;
  return { subject, html, text };
}

/** For previews and tests: the email as it would be sent. */
export const previewInviteHtml = (email: string, kind: "athlete" | "socio" | "jugador", inviter: string) =>
  inviteHtml(email, {
    inviter,
    who: kind === "athlete" ? `${inviter}, tu coach,` : kind === "socio" ? `${inviter}, tu gimnasio,` : `${inviter}, tu club,`,
    place: kind === "athlete" ? "coach" : kind === "socio" ? "gym" : "club",
    role: kind === "athlete" ? "atleta" : kind,
    landing: "/ingresar-atleta",
    magic: true,
  }, "https://togo-training.com/ingresar-atleta");
