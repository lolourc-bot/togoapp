-- El mail de invitación del coach ya crea la cuenta del atleta (Supabase le pone una contraseña al azar). Si después
-- la persona va a "Crear cuenta" con ese mail, la app la deja terminarla ahí mismo (nombre + contraseña).
-- Solo vale para cuentas creadas por la invitación y nunca usadas: sin nombre cargado, sin vincular con nada
-- (ni ficha de atleta, ni club/gimnasio), que no armaron cuenta de coach, y con una invitación pendiente a ese mail.
-- Lo usa el servidor (service role), no el navegador.
create or replace function public.invited_account_to_activate(p_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select u.id from auth.users u
   where lower(u.email) = lower(trim(p_email))
     and coalesce(trim(u.raw_user_meta_data->>'full_name'), '') = ''
     and not exists (select 1 from public.athletes a where a.auth_user_id = u.id)
     and not exists (select 1 from public.institution_members m where m.auth_user_id = u.id)
     and not exists (select 1 from public.institution_coaches c where c.auth_user_id = u.id)
     and not exists (select 1 from public.institution_staff s where s.auth_user_id = u.id)
     and not exists (select 1 from public.profiles p where p.id = u.id and p.onboarded)
     and exists (select 1 from public.athletes a where lower(a.email) = lower(u.email) and a.auth_user_id is null)
   limit 1;
$$;
revoke all on function public.invited_account_to_activate(text) from public, anon, authenticated;
grant execute on function public.invited_account_to_activate(text) to service_role;

drop function if exists public.invited_account_check(text);
