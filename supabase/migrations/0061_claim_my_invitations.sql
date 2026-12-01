-- "Me invitó un club o un gimnasio": con solo entrar con el mail invitado, se vinculan todas las invitaciones
-- pendientes de ese mail (personal, entrenador/a, socio/jugador) y se devuelve a dónde llevar a la persona.

-- Personal invitado por mail (antes solo se aceptaba con el link).
create or replace function public.claim_institution_staff()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.institution_staff
     set auth_user_id = auth.uid(), status = 'active', accepted_at = coalesce(accepted_at, now())
   where status = 'pending' and auth_user_id is null
     and lower(email) = lower((select email from auth.users where id = auth.uid()));
end;
$$;
grant execute on function public.claim_institution_staff() to authenticated;

create or replace function public.claim_my_invitations()
returns table (staff boolean, coach boolean, member boolean, member_mode text, institution_name text)
language plpgsql security definer set search_path = public as $$
begin
  perform public.claim_institution_staff();
  perform public.claim_institution_coach();
  perform public.claim_athlete_profile();  -- incluye claim_institution_member()
  return query
    select
      exists (select 1 from public.institution_staff s where s.auth_user_id = auth.uid() and s.status = 'active'),
      exists (select 1 from public.institution_coaches c where c.auth_user_id = auth.uid() and c.status = 'active'),
      exists (select 1 from public.institution_members m where m.auth_user_id = auth.uid()),
      (select i.mode from public.institution_members m join public.institutions i on i.id = m.institution_id
        where m.auth_user_id = auth.uid() order by m.created_at limit 1),
      coalesce(
        (select i.name from public.institution_staff s join public.institutions i on i.id = s.institution_id where s.auth_user_id = auth.uid() limit 1),
        (select i.name from public.institution_coaches c join public.institutions i on i.id = c.institution_id where c.auth_user_id = auth.uid() limit 1),
        (select i.name from public.institution_members m join public.institutions i on i.id = m.institution_id where m.auth_user_id = auth.uid() limit 1)
      );
end;
$$;
grant execute on function public.claim_my_invitations() to authenticated;
