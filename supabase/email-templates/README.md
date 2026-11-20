# Mails de TOGO (Supabase Auth)

Se pegan en **Supabase → Authentication → Email Templates**. En cada plantilla: copiar el asunto y pegar el HTML del archivo en "Message body".

| Plantilla en Supabase | Asunto | Archivo |
|---|---|---|
| Reset Password | Restablecé tu contraseña de TOGO | recuperar-contrasena.html |
| Confirm signup | Confirmá tu cuenta de TOGO | confirmar-cuenta.html |
| Invite user | Te invitaron a TOGO | invitacion.html |
| Change Email Address | Confirmá tu nuevo mail de TOGO | cambio-de-mail.html |
| Magic Link | Tu link para entrar a TOGO | link-de-acceso.html |

El logo se carga desde `{{ .SiteURL }}/favicon.png`: se ve cuando el **Site URL** de Supabase (Authentication → URL Configuration) apunta al dominio de TOGO ya publicado.
