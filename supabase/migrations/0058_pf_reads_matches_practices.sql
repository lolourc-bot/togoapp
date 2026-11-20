-- Club: partidos y prácticas los carga el entrenador/a (y el club); el preparador/a físico/a solo los ve.

create or replace function public.can_manage_team_matches(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.leads_institution_team(p_team_id) or exists (
    select 1 from public.institution_teams t where t.id = p_team_id and public.institution_has_full_access(t.institution_id)
  );
$$;

create or replace function public.can_view_team_matches(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.can_manage_team_matches(p_team_id)
    or public.trains_institution_team(p_team_id)
    or exists (
      select 1 from public.institution_teams t join public.institution_staff s on s.institution_id = t.institution_id
       where t.id = p_team_id and s.auth_user_id = auth.uid() and s.status = 'active' and s.permission = 'medical'
    )
    or exists (select 1 from public.institution_members m where m.team_id = p_team_id and m.auth_user_id = auth.uid());
$$;

-- Prácticas y asistencia: el entrenador/a las maneja; el PF las ve.
drop policy if exists "Trainers manage own team practices" on public.institution_practices;
drop policy if exists "Team staff view practices" on public.institution_practices;
create policy "Team staff view practices" on public.institution_practices for select using (public.coaches_institution_team(team_id));
drop policy if exists "Team leads manage practices" on public.institution_practices;
create policy "Team leads manage practices" on public.institution_practices
  using (public.leads_institution_team(team_id)) with check (public.leads_institution_team(team_id));

drop policy if exists "Trainers manage own team attendance" on public.institution_practice_attendance;
drop policy if exists "Team staff view attendance" on public.institution_practice_attendance;
create policy "Team staff view attendance" on public.institution_practice_attendance for select
  using (exists (select 1 from public.institution_practices p where p.id = institution_practice_attendance.practice_id and public.coaches_institution_team(p.team_id)));
drop policy if exists "Team leads manage attendance" on public.institution_practice_attendance;
create policy "Team leads manage attendance" on public.institution_practice_attendance
  using (exists (select 1 from public.institution_practices p where p.id = institution_practice_attendance.practice_id and public.leads_institution_team(p.team_id)))
  with check (exists (select 1 from public.institution_practices p where p.id = institution_practice_attendance.practice_id and public.leads_institution_team(p.team_id)));
