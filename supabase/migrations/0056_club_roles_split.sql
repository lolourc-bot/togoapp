-- Club: entrenador/a ≠ preparador/a físico/a.
--
--   * Entrenador/a (institution_coaches.role = 'coach' en un club): dirige el plantel. Agrega jugadores (nuevos o del
--     club), los saca y les pone el puesto; carga partidos; chatea con sus jugadores; ve lesiones, bienestar,
--     nutrición y carga. NO ve ni arma sesiones de entrenamiento.
--   * Preparador/a físico/a (role = 'pf'): arma y publica las rutinas (puede elegir qué jugadores ve cada una).
--   * En el gimnasio no cambia nada: el entrenador asignado al socio entrena como siempre.
-- Además: puesto de cada jugador (para filtrar) y si es entrenador o entrenadora (para mostrarlo bien).

alter table public.institution_members add column if not exists position text;
alter table public.institution_coaches add column if not exists gender text check (gender in ('m', 'f'));

-- ¿El usuario es entrenador/a (no PF) de ese equipo del club?
create or replace function public.leads_institution_team(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.institution_team_staff ts join public.institution_coaches c on c.id = ts.coach_id
     where ts.team_id = p_team_id and c.auth_user_id = auth.uid() and c.status = 'active' and c.role = 'coach'
  );
$$;

-- ¿El usuario es PF de ese equipo? (quien entrena en el club)
create or replace function public.trains_institution_team(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.institution_team_staff ts join public.institution_coaches c on c.id = ts.coach_id
     where ts.team_id = p_team_id and c.auth_user_id = auth.uid() and c.status = 'active' and c.role = 'pf'
  );
$$;

-- Entrenar (sesiones, programas, notas): coach dueño, dueño/acceso completo de la institución, entrenador del gym
-- asignado al socio, o PF del equipo del jugador. El entrenador/a del club ya no.
create or replace function public.can_train_athlete(p_athlete_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.athletes a
     where a.id = p_athlete_id
       and (
         a.coach_id = auth.uid()
         or (a.institution_id is not null and (
               public.institution_has_full_access(a.institution_id)
               or exists (
                 select 1 from public.institution_members m
                  where m.id = a.institution_member_id
                    and (
                      (m.coach_id is not null and m.coach_id = public.my_institution_coach_id(a.institution_id))
                      or (m.team_id is not null and public.trains_institution_team(m.team_id))
                    )
               )
         ))
       )
  );
$$;

-- Dirigir al jugador (entrenador/a del club): seguimiento y chat, sin sesiones.
create or replace function public.leads_athlete(p_athlete_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.athletes a join public.institution_members m on m.id = a.institution_member_id
     where a.id = p_athlete_id and m.team_id is not null and public.leads_institution_team(m.team_id)
  );
$$;

-- Ver al jugador: quien lo entrena, quien lo dirige, cuerpo médico y nutrición.
create or replace function public.can_view_athlete(p_athlete_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.can_train_athlete(p_athlete_id) or public.leads_athlete(p_athlete_id) or exists (
    select 1 from public.athletes a
      join public.institution_staff s on s.institution_id = a.institution_id
     where a.id = p_athlete_id and s.auth_user_id = auth.uid() and s.status = 'active'
       and s.permission in ('medical', 'nutrition')
  );
$$;
grant execute on function public.leads_institution_team(uuid), public.trains_institution_team(uuid), public.leads_athlete(uuid) to authenticated;

-- Seguimiento que ve el entrenador/a: bienestar (ver), mensajes y avisos al jugador (chat).
drop policy if exists "Team leads view wellness" on public.wellness_checkins;
create policy "Team leads view wellness" on public.wellness_checkins for select using (public.leads_athlete(athlete_id));
drop policy if exists "Team leads manage messages" on public.messages;
create policy "Team leads manage messages" on public.messages
  using (public.leads_athlete(athlete_id))
  with check (public.leads_athlete(athlete_id) and public.is_my_coach_id(coach_id));
drop policy if exists "Team leads notify athletes" on public.notifications;
create policy "Team leads notify athletes" on public.notifications for insert
  with check (athlete_id is not null and public.leads_athlete(athlete_id) and public.is_my_coach_id(coach_id));

-- Lesiones y nutrición: el entrenador/a también las ve.
create or replace function public.can_view_injury(p_injury_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.athlete_injuries i join public.athletes a on a.id = i.athlete_id
     where i.id = p_injury_id
       and (public.can_manage_injuries(i.institution_id) or public.can_train_athlete(i.athlete_id)
            or public.leads_athlete(i.athlete_id) or a.auth_user_id = auth.uid())
  );
$$;
create or replace function public.can_view_nutrition(p_athlete_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.athletes a
     where a.id = p_athlete_id and a.institution_id is not null
       and (
         public.can_manage_nutrition(a.institution_id)
         or public.can_train_athlete(a.id)
         or public.leads_athlete(a.id)
         or a.auth_user_id = auth.uid()
         or exists (select 1 from public.institution_staff s
                     where s.institution_id = a.institution_id and s.auth_user_id = auth.uid()
                       and s.status = 'active' and s.permission = 'medical')
       )
  );
$$;

-- Carga: la ven quien entrena y quien dirige (el entrenador/a no ve las sesiones, así que se calcula acá adentro
-- solo para los jugadores que puede ver).
create or replace function public.athlete_weekly_load(p_athlete_ids uuid[], p_weeks integer default 6)
returns table (athlete_id uuid, week_start date, session_load integer, match_load integer, rated integer, unrated integer)
language sql stable security definer set search_path = public as $$
  with allowed as (
    select x as id from unnest(p_athlete_ids) x
     where public.can_train_athlete(x) or public.leads_athlete(x)
        or exists (select 1 from public.athletes a where a.id = x and a.auth_user_id = auth.uid())
  ),
  since as (select (date_trunc('week', current_date)::date - (p_weeks - 1) * 7) as d),
  allrows as (
    select s.athlete_id, date_trunc('week', s.date::date)::date as wk, c.rpe,
           coalesce(nullif(c.duration_seconds, 0) / 60, s.minutes, 0) as mins, 's' as kind
      from public.athlete_sessions s join public.session_completions c on c.session_id = s.id
     where s.athlete_id in (select id from allowed) and s.date::date >= (select d from since)
    union all
    select mp.athlete_id, date_trunc('week', mt.match_date)::date, mp.rpe, mp.minutes, 'm'
      from public.institution_match_players mp join public.institution_matches mt on mt.id = mp.match_id
     where mp.athlete_id in (select id from allowed) and mp.minutes > 0 and mt.match_date >= (select d from since)
  )
  select athlete_id, wk,
         coalesce(sum(rpe * mins) filter (where kind = 's' and rpe is not null), 0)::integer,
         coalesce(sum(rpe * mins) filter (where kind = 'm' and rpe is not null), 0)::integer,
         count(*) filter (where rpe is not null)::integer,
         count(*) filter (where rpe is null)::integer
    from allrows
   group by athlete_id, wk;
$$;

create or replace function public.athlete_load_window(p_athlete_ids uuid[])
returns table (athlete_id uuid, acute integer, chronic integer, unrated integer)
language sql stable security definer set search_path = public as $$
  with allowed as (
    select x as id from unnest(p_athlete_ids) x
     where public.can_train_athlete(x) or public.leads_athlete(x)
        or exists (select 1 from public.athletes a where a.id = x and a.auth_user_id = auth.uid())
  ),
  rows as (
    select s.athlete_id, s.date::date as d, c.rpe, coalesce(nullif(c.duration_seconds, 0) / 60, s.minutes, 0) as mins
      from public.athlete_sessions s join public.session_completions c on c.session_id = s.id
     where s.athlete_id in (select id from allowed) and s.date::date > current_date - 28
    union all
    select mp.athlete_id, mt.match_date, mp.rpe, mp.minutes
      from public.institution_match_players mp join public.institution_matches mt on mt.id = mp.match_id
     where mp.athlete_id in (select id from allowed) and mp.minutes > 0 and mt.match_date > current_date - 28
  )
  select athlete_id,
         coalesce(sum(rpe * mins) filter (where d > current_date - 7 and rpe is not null), 0)::integer,
         round(coalesce(sum(rpe * mins) filter (where rpe is not null), 0) / 4.0)::integer,
         count(*) filter (where rpe is null and d > current_date - 7)::integer
    from rows
   group by athlete_id;
$$;

-- Plantel: el entrenador/a agrega jugadores nuevos a sus equipos, suma jugadores del club que no tienen equipo,
-- saca jugadores de sus equipos y edita su puesto. No borra jugadores (eso lo hace el club).
drop policy if exists "Team leads view free members" on public.institution_members;
create policy "Team leads view free members" on public.institution_members for select
  using (team_id is null and exists (
    select 1 from public.institution_coaches c
     where c.institution_id = institution_members.institution_id and c.auth_user_id = auth.uid()
       and c.status = 'active' and c.role = 'coach'
  ));
drop policy if exists "Team leads add members" on public.institution_members;
create policy "Team leads add members" on public.institution_members for insert
  with check (team_id is not null and public.leads_institution_team(team_id)
              and exists (select 1 from public.institution_teams t where t.id = team_id and t.institution_id = institution_members.institution_id));
drop policy if exists "Team leads edit roster" on public.institution_members;
create policy "Team leads edit roster" on public.institution_members for update
  using ((team_id is not null and public.leads_institution_team(team_id))
         or (team_id is null and exists (
               select 1 from public.institution_coaches c
                where c.institution_id = institution_members.institution_id and c.auth_user_id = auth.uid()
                  and c.status = 'active' and c.role = 'coach')))
  with check (team_id is null or public.leads_institution_team(team_id));

-- El jugador ve a quienes lo dirigen y entrenan, con su género para mostrar "Entrenadora" / "Preparadora física".
drop function if exists public.my_trainers();
create or replace function public.my_trainers()
returns table (athlete_id uuid, coach_id uuid, full_name text, role text, institution_id uuid, gender text)
language sql security definer set search_path = public stable as $$
  select a.id, a.coach_id, coalesce(p.full_name, 'Tu coach'), 'coach'::text, null::uuid, null::text
    from public.athletes a left join public.profiles p on p.id = a.coach_id
   where a.auth_user_id = auth.uid() and a.institution_id is null
  union all
  select distinct a.id, c.auth_user_id, c.full_name, c.role, a.institution_id, c.gender
    from public.athletes a
    join public.institution_members m on m.id = a.institution_member_id
    join public.institution_coaches c on c.institution_id = a.institution_id and c.status = 'active' and c.auth_user_id is not null
   where a.auth_user_id = auth.uid()
     and (c.id = m.coach_id
          or exists (select 1 from public.institution_team_staff ts where ts.team_id = m.team_id and ts.coach_id = c.id));
$$;
grant execute on function public.my_trainers() to authenticated;
