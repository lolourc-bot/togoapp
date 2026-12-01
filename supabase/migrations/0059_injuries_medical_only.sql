-- Las lesiones las carga solo el cuerpo médico (kinesiólogos y médicos que invita el club).
-- El club (dueño / acceso completo) las ve pero no las carga ni las edita.

create or replace function public.can_manage_injuries(p_institution_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.institution_staff s
     where s.institution_id = p_institution_id and s.auth_user_id = auth.uid()
       and s.status = 'active' and s.permission = 'medical'
  );
$$;

create or replace function public.can_view_injury(p_injury_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.athlete_injuries i join public.athletes a on a.id = i.athlete_id
     where i.id = p_injury_id
       and (public.can_manage_injuries(i.institution_id) or public.institution_has_full_access(i.institution_id)
            or public.can_train_athlete(i.athlete_id) or public.leads_athlete(i.athlete_id) or a.auth_user_id = auth.uid())
  );
$$;
