-- The invitation button no longer expires: it opens "Crear cuenta" with the invited email, and the person finishes the
-- account that the invitation created (name + password). Before, only athletes invited by a coach could do this;
-- now club players and gym members can too.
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
     and (exists (select 1 from public.athletes a where lower(a.email) = lower(u.email) and a.auth_user_id is null)
          or exists (select 1 from public.institution_members m where lower(m.email) = lower(u.email) and m.auth_user_id is null))
   limit 1;
$$;
revoke all on function public.invited_account_to_activate(text) from public, anon, authenticated;
grant execute on function public.invited_account_to_activate(text) to service_role;
