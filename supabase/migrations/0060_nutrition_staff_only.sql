-- Nutrición: mediciones y pautas las cargan solo los nutricionistas que invita el club.
-- El club (dueño / acceso completo) las ve pero no las carga ni las edita.

create or replace function public.can_manage_nutrition(p_institution_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.institution_staff s
     where s.institution_id = p_institution_id and s.auth_user_id = auth.uid()
       and s.status = 'active' and s.permission = 'nutrition'
  );
$$;

create or replace function public.can_view_nutrition(p_athlete_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.athletes a
     where a.id = p_athlete_id and a.institution_id is not null
       and (
         public.can_manage_nutrition(a.institution_id)
         or public.institution_has_full_access(a.institution_id)
         or public.can_train_athlete(a.id)
         or public.leads_athlete(a.id)
         or a.auth_user_id = auth.uid()
         or exists (select 1 from public.institution_staff s
                     where s.institution_id = a.institution_id and s.auth_user_id = auth.uid()
                       and s.status = 'active' and s.permission = 'medical')
       )
  );
$$;
