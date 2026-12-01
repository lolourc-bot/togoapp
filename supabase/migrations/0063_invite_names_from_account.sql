-- Invitaciones con solo el mail: el club/gimnasio ya no escribe el nombre. Cuando la persona entra, toma el nombre
-- que puso en su cuenta (auth.users → raw_user_meta_data.full_name). Mientras no entra, se muestra la parte del mail
-- antes de la @ (la app la guarda así al invitar).

create or replace function public.my_account_name()
returns text language sql stable security definer set search_path = public as $$
  select nullif(trim(raw_user_meta_data->>'full_name'), '') from auth.users where id = auth.uid();
$$;
grant execute on function public.my_account_name() to authenticated;

create or replace function public.claim_institution_staff()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.institution_staff
     set auth_user_id = auth.uid(), status = 'active', accepted_at = coalesce(accepted_at, now()),
         full_name = coalesce(public.my_account_name(), full_name)
   where status = 'pending' and auth_user_id is null
     and lower(email) = lower((select email from auth.users where id = auth.uid()));
end;
$$;

create or replace function public.claim_institution_coach()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.institution_coaches
     set auth_user_id = auth.uid(), status = 'active', accepted_at = coalesce(accepted_at, now()),
         full_name = coalesce(public.my_account_name(), full_name)
   where auth_user_id is null and email is not null
     and lower(email) = lower((select email from auth.users where id = auth.uid()));
end;
$$;

-- El trigger sync_member_athlete copia el nombre nuevo a la ficha de atleta compartida.
create or replace function public.claim_institution_member()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.institution_members
     set auth_user_id = auth.uid(),
         full_name = coalesce(public.my_account_name(), full_name)
   where auth_user_id is null and email is not null
     and lower(email) = lower((select email from auth.users where id = auth.uid()));
end;
$$;

-- Los que ya entraron con un nombre provisorio (la parte del mail antes de la @) toman el nombre de su cuenta.
update public.institution_staff s
   set full_name = nullif(trim(u.raw_user_meta_data->>'full_name'), '')
  from auth.users u
 where u.id = s.auth_user_id and nullif(trim(u.raw_user_meta_data->>'full_name'), '') is not null
   and (s.full_name is null or s.full_name = split_part(s.email, '@', 1));
update public.institution_coaches c
   set full_name = nullif(trim(u.raw_user_meta_data->>'full_name'), '')
  from auth.users u
 where u.id = c.auth_user_id and nullif(trim(u.raw_user_meta_data->>'full_name'), '') is not null
   and c.full_name = split_part(c.email, '@', 1);
update public.institution_members m
   set full_name = nullif(trim(u.raw_user_meta_data->>'full_name'), '')
  from auth.users u
 where u.id = m.auth_user_id and nullif(trim(u.raw_user_meta_data->>'full_name'), '') is not null
   and m.full_name = split_part(m.email, '@', 1);
