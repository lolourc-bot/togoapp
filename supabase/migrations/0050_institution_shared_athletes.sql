-- Etapa 0 · Instituciones con coaches y atletas de TOGO.
--
-- Hasta acá, gym/club eran un mundo aparte: entrenadores sin cuenta y socios sin las herramientas de TOGO.
-- Desde esta migración:
--   * Cada socio/jugador (institution_members) tiene UN atleta de TOGO (athletes), que pertenece a la
--     institución (athletes.coach_id = dueño de la institución, athletes.institution_member_id = el socio).
--     Lo mantiene un trigger: alta, cambios de nombre/mail/estado y la cuenta del socio se copian solos.
--   * Los entrenadores de la institución (institution_coaches) tienen cuenta (auth_user_id) y un rol:
--     'coach' (entrenador) o 'pf' (preparador físico). Pueden estar a cargo de varios equipos
--     (institution_team_staff). Trabajan con los atletas de sus equipos (club) o asignados a ellos (gym)
--     usando la app de coach normal (sesiones, programas, mensajes, bienestar).
--   * Cada equipo del club tiene su equipo de TOGO (teams) con sus integrantes (team_members), para las
--     sesiones de equipo y el chat de equipo. También lo mantienen triggers.
--   * Nuevos permisos de staff: 'medical' (cuerpo médico) y 'nutrition' (nutrición): ven a los atletas de la
--     institución; sus propias tablas llegan en las etapas siguientes.
-- Los coaches independientes no cambian: todas las reglas nuevas se SUMAN a las existentes ("o también…").

-- ───────────────────────────── 1. Roles y cuentas ─────────────────────────────

alter table public.institution_coaches add column if not exists auth_user_id uuid references auth.users(id) on delete set null;
alter table public.institution_coaches add column if not exists role text not null default 'coach' check (role in ('coach', 'pf'));
alter table public.institution_coaches add column if not exists status text not null default 'pending' check (status in ('pending', 'active'));
alter table public.institution_coaches add column if not exists accepted_at timestamptz;
create index if not exists institution_coaches_auth_user_id_idx on public.institution_coaches(auth_user_id);
create unique index if not exists institution_coaches_institution_auth_idx
  on public.institution_coaches(institution_id, auth_user_id) where auth_user_id is not null;

-- Un equipo puede tener varios entrenadores/PF y un entrenador varios equipos.
create table if not exists public.institution_team_staff (
  team_id uuid not null references public.institution_teams(id) on delete cascade,
  coach_id uuid not null references public.institution_coaches(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (team_id, coach_id)
);
create index if not exists institution_team_staff_coach_idx on public.institution_team_staff(coach_id);
alter table public.institution_team_staff enable row level security;
-- Lo que ya estaba cargado como "entrenador del equipo" pasa a la tabla nueva.
insert into public.institution_team_staff (team_id, coach_id)
select id, coach_id from public.institution_teams where coach_id is not null
on conflict do nothing;

-- Cuerpo médico y nutrición, además de acceso completo y recepción.
alter table public.institution_staff drop constraint if exists institution_staff_permission_check;
alter table public.institution_staff add constraint institution_staff_permission_check
  check (permission in ('full_access', 'reception', 'medical', 'nutrition'));

-- Al iniciar sesión, la cuenta se vincula a la ficha de entrenador que tenga su mismo mail
-- (igual que claim_institution_member para socios).
create or replace function public.claim_institution_coach()
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.institution_coaches
     set auth_user_id = auth.uid(), status = 'active', accepted_at = coalesce(accepted_at, now())
   where auth_user_id is null and email is not null
     and lower(email) = lower((select email from auth.users where id = auth.uid()));
end;
$$;
grant execute on function public.claim_institution_coach() to authenticated;

-- ───────────────────────────── 2. Atletas compartidos ─────────────────────────────

alter table public.athletes add column if not exists institution_id uuid references public.institutions(id) on delete cascade;
alter table public.athletes add column if not exists institution_member_id uuid references public.institution_members(id) on delete cascade;
create unique index if not exists athletes_institution_member_idx on public.athletes(institution_member_id) where institution_member_id is not null;
create index if not exists athletes_institution_idx on public.athletes(institution_id);

create or replace function public.sync_member_athlete()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.institutions where id = new.institution_id;
  if v_owner is null then return new; end if;
  insert into public.athletes (coach_id, full_name, email, auth_user_id, status, institution_id, institution_member_id)
  values (v_owner, new.full_name, new.email, new.auth_user_id, new.status, new.institution_id, new.id)
  on conflict (institution_member_id) where institution_member_id is not null do update
     set full_name = excluded.full_name,
         email = excluded.email,
         -- Never drop a login already linked (the athlete may have signed up from the athlete app first).
         auth_user_id = coalesce(excluded.auth_user_id, public.athletes.auth_user_id),
         status = excluded.status;
  return new;
end;
$$;
drop trigger if exists institution_member_athlete_sync on public.institution_members;
create trigger institution_member_athlete_sync
  after insert or update of full_name, email, auth_user_id, status on public.institution_members
  for each row execute function public.sync_member_athlete();

-- Socios que ya existían.
insert into public.athletes (coach_id, full_name, email, auth_user_id, status, institution_id, institution_member_id)
select i.owner_id, m.full_name, m.email, m.auth_user_id, m.status, m.institution_id, m.id
  from public.institution_members m join public.institutions i on i.id = m.institution_id
on conflict (institution_member_id) where institution_member_id is not null do nothing;

-- ───────────────────────────── 3. Equipos del club ↔ equipos de TOGO ─────────────────────────────

alter table public.teams add column if not exists institution_team_id uuid references public.institution_teams(id) on delete cascade;
create unique index if not exists teams_institution_team_idx on public.teams(institution_team_id) where institution_team_id is not null;

create or replace function public.sync_institution_team()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.institutions where id = new.institution_id;
  if v_owner is null then return new; end if;
  insert into public.teams (coach_id, name, institution_team_id)
  values (v_owner, new.name, new.id)
  on conflict (institution_team_id) where institution_team_id is not null do update set name = excluded.name;
  return new;
end;
$$;
drop trigger if exists institution_team_togo_sync on public.institution_teams;
create trigger institution_team_togo_sync
  after insert or update of name on public.institution_teams
  for each row execute function public.sync_institution_team();

insert into public.teams (coach_id, name, institution_team_id)
select i.owner_id, t.name, t.id from public.institution_teams t join public.institutions i on i.id = t.institution_id
on conflict (institution_team_id) where institution_team_id is not null do nothing;

-- Integrantes: el equipo del socio (institution_members.team_id) define su team_members.
create or replace function public.sync_member_team()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_athlete uuid;
  v_team uuid;
  v_owner uuid;
begin
  select id, coach_id into v_athlete, v_owner from public.athletes where institution_member_id = new.id;
  if v_athlete is null then return new; end if;
  delete from public.team_members tm
   using public.teams t
   where tm.team_id = t.id and tm.athlete_id = v_athlete and t.institution_team_id is not null;
  if new.team_id is not null then
    select id into v_team from public.teams where institution_team_id = new.team_id;
    if v_team is not null then
      insert into public.team_members (coach_id, team_id, athlete_id) values (v_owner, v_team, v_athlete)
      on conflict (team_id, athlete_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;
-- Corre después del trigger que crea el atleta (los triggers del mismo evento van en orden alfabético).
drop trigger if exists institution_member_team_sync on public.institution_members;
create trigger institution_member_team_sync
  after insert or update of team_id on public.institution_members
  for each row execute function public.sync_member_team();

insert into public.team_members (coach_id, team_id, athlete_id)
select a.coach_id, t.id, a.id
  from public.institution_members m
  join public.athletes a on a.institution_member_id = m.id
  join public.teams t on t.institution_team_id = m.team_id
 where m.team_id is not null
on conflict (team_id, athlete_id) do nothing;

-- ───────────────────────────── 4. Quién puede trabajar con qué ─────────────────────────────

-- La ficha de entrenador activa del usuario en esa institución (o null).
create or replace function public.my_institution_coach_id(p_institution_id uuid)
returns uuid language sql security definer set search_path = public stable as $$
  select c.id from public.institution_coaches c
   where c.institution_id = p_institution_id and c.auth_user_id = auth.uid() and c.status = 'active'
   limit 1;
$$;

-- Dueño, acceso completo o entrenador/PF activo de la institución.
create or replace function public.is_institution_trainer(p_institution_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.institution_has_full_access(p_institution_id) or public.my_institution_coach_id(p_institution_id) is not null;
$$;

-- ¿El usuario es entrenador/PF a cargo de este equipo de la institución?
create or replace function public.coaches_institution_team(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.institution_team_staff ts
      join public.institution_coaches c on c.id = ts.coach_id
     where ts.team_id = p_team_id and c.auth_user_id = auth.uid() and c.status = 'active'
  );
$$;

-- Entrenar a un atleta: su coach dueño (coaches independientes, como siempre) o, si es de una institución,
-- el dueño/acceso completo, el entrenador asignado (gym) o el entrenador/PF de su equipo (club).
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
                      or (m.team_id is not null and public.coaches_institution_team(m.team_id))
                    )
               )
         ))
       )
  );
$$;

-- Ver a un atleta: quien lo entrena, más el cuerpo médico y nutrición de su institución.
create or replace function public.can_view_athlete(p_athlete_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.can_train_athlete(p_athlete_id) or exists (
    select 1 from public.athletes a
      join public.institution_staff s on s.institution_id = a.institution_id
     where a.id = p_athlete_id and s.auth_user_id = auth.uid() and s.status = 'active'
       and s.permission in ('medical', 'nutrition')
  );
$$;

-- Un equipo de TOGO: su coach dueño o, si viene de un equipo de la institución, el dueño/acceso completo
-- y los entrenadores/PF del equipo.
create or replace function public.can_manage_team(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.teams t
     where t.id = p_team_id
       and (
         t.coach_id = auth.uid()
         or (t.institution_team_id is not null and (
               public.coaches_institution_team(t.institution_team_id)
               or exists (select 1 from public.institution_teams it
                           where it.id = t.institution_team_id and public.institution_has_full_access(it.institution_id))
         ))
       )
  );
$$;

-- El autor (coach_id) de una fila nueva sobre un atleta de institución tiene que ser alguien que lo entrena
-- (vos mismo), así nadie firma sesiones o mensajes a nombre de otro.
create or replace function public.is_my_coach_id(p_coach_id uuid)
returns boolean language sql stable as $$ select p_coach_id = auth.uid() $$;

grant execute on function public.my_institution_coach_id(uuid), public.is_institution_trainer(uuid),
  public.coaches_institution_team(uuid), public.can_train_athlete(uuid), public.can_view_athlete(uuid),
  public.can_manage_team(uuid), public.is_my_coach_id(uuid) to authenticated;

-- ───────────────────────────── 5. Reglas nuevas (se suman a las existentes) ─────────────────────────────

-- Atletas: verlos y editar su ficha (no crearlos ni borrarlos: eso lo hace la institución con sus socios).
drop policy if exists "Institution staff views athletes" on public.athletes;
create policy "Institution staff views athletes" on public.athletes for select
  using (institution_id is not null and public.can_view_athlete(id));
drop policy if exists "Institution trainers edit athletes" on public.athletes;
create policy "Institution trainers edit athletes" on public.athletes for update
  using (institution_id is not null and public.can_train_athlete(id))
  with check (institution_id is not null and public.can_train_athlete(id));

-- Tablas por atleta donde trabaja quien lo entrena. Lo que crea queda firmado por quien lo crea.
do $$
declare
  t text;
begin
  foreach t in array array['athlete_sessions', 'wellness_checkins', 'athlete_notes', 'program_assignments', 'messages', 'notifications']
  loop
    execute format('drop policy if exists "Institution trainers manage %1$s" on public.%1$I', t);
    execute format(
      'create policy "Institution trainers manage %1$s" on public.%1$I
         using (athlete_id is not null and public.can_train_athlete(athlete_id))
         with check (athlete_id is not null and public.can_train_athlete(athlete_id) and public.is_my_coach_id(coach_id))',
      t);
  end loop;
end $$;

-- Las sesiones que creó otro entrenador del mismo atleta también se pueden editar (trabajo en equipo):
-- la regla de arriba exige firmar como uno mismo al crear; al editar, se mantiene el autor original.
drop policy if exists "Institution trainers edit others sessions" on public.athlete_sessions;
create policy "Institution trainers edit others sessions" on public.athlete_sessions for update
  using (public.can_train_athlete(athlete_id))
  with check (public.can_train_athlete(athlete_id));

-- Series registradas y sesiones completadas (cuelgan de la sesión).
drop policy if exists "Institution trainers view athlete_session_sets" on public.athlete_session_sets;
create policy "Institution trainers view athlete_session_sets" on public.athlete_session_sets for select
  using (exists (select 1 from public.athlete_sessions s where s.id = athlete_session_sets.session_id and public.can_train_athlete(s.athlete_id)));
drop policy if exists "Institution trainers view session_completions" on public.session_completions;
create policy "Institution trainers view session_completions" on public.session_completions for select
  using (exists (select 1 from public.athlete_sessions s where s.id = session_completions.session_id and public.can_train_athlete(s.athlete_id)));

-- Strava: verlo.
drop policy if exists "Institution trainers view athlete_strava_connections" on public.athlete_strava_connections;
create policy "Institution trainers view athlete_strava_connections" on public.athlete_strava_connections for select
  using (public.can_train_athlete(athlete_id));

-- Equipos de TOGO que vienen del club: verlos y editar su configuración (foto, descripción, funciones).
-- Los integrantes los define la institución (socio → equipo), así que acá solo se ven.
drop policy if exists "Institution trainers view teams" on public.teams;
create policy "Institution trainers view teams" on public.teams for select
  using (institution_team_id is not null and public.can_manage_team(id));
drop policy if exists "Institution trainers edit teams" on public.teams;
create policy "Institution trainers edit teams" on public.teams for update
  using (institution_team_id is not null and public.can_manage_team(id))
  with check (institution_team_id is not null and public.can_manage_team(id));
drop policy if exists "Institution trainers view team_members" on public.team_members;
create policy "Institution trainers view team_members" on public.team_members for select
  using (public.can_manage_team(team_id));
drop policy if exists "Institution trainers manage team_messages" on public.team_messages;
create policy "Institution trainers manage team_messages" on public.team_messages
  using (public.can_manage_team(team_id))
  with check (public.can_manage_team(team_id) and public.is_my_coach_id(coach_id));

-- ───────────────────────────── 6. Lo que ve y hace el entrenador dentro de la institución ─────────────────────────────

-- La institución, sus entrenadores (para nombres) y la tabla de equipos a cargo.
drop policy if exists "Trainers read institution" on public.institutions;
create policy "Trainers read institution" on public.institutions for select
  using (public.my_institution_coach_id(id) is not null);
drop policy if exists "Trainers read institution_coaches" on public.institution_coaches;
create policy "Trainers read institution_coaches" on public.institution_coaches for select
  using (public.my_institution_coach_id(institution_id) is not null);
drop policy if exists "Staff reads institution_team_staff" on public.institution_team_staff;
create policy "Staff reads institution_team_staff" on public.institution_team_staff for select
  using (exists (select 1 from public.institution_teams t where t.id = institution_team_staff.team_id
                  and (public.institution_has_read_access(t.institution_id) or public.my_institution_coach_id(t.institution_id) is not null)));
drop policy if exists "Full access manages institution_team_staff" on public.institution_team_staff;
create policy "Full access manages institution_team_staff" on public.institution_team_staff
  using (exists (select 1 from public.institution_teams t where t.id = institution_team_staff.team_id and public.institution_has_full_access(t.institution_id)))
  with check (exists (select 1 from public.institution_teams t where t.id = institution_team_staff.team_id and public.institution_has_full_access(t.institution_id)));

-- Club: sus equipos (ver y editarlos), sus jugadores (ver), sus prácticas y la asistencia (todo).
drop policy if exists "Trainers view own teams" on public.institution_teams;
create policy "Trainers view own teams" on public.institution_teams for select using (public.coaches_institution_team(id));
drop policy if exists "Trainers edit own teams" on public.institution_teams;
create policy "Trainers edit own teams" on public.institution_teams for update
  using (public.coaches_institution_team(id)) with check (public.coaches_institution_team(id));
drop policy if exists "Trainers view own members" on public.institution_members;
create policy "Trainers view own members" on public.institution_members for select
  using ((team_id is not null and public.coaches_institution_team(team_id))
         or (coach_id is not null and coach_id = public.my_institution_coach_id(institution_id)));
drop policy if exists "Trainers manage own team practices" on public.institution_practices;
create policy "Trainers manage own team practices" on public.institution_practices
  using (public.coaches_institution_team(team_id)) with check (public.coaches_institution_team(team_id));
drop policy if exists "Trainers manage own team attendance" on public.institution_practice_attendance;
create policy "Trainers manage own team attendance" on public.institution_practice_attendance
  using (exists (select 1 from public.institution_practices p where p.id = institution_practice_attendance.practice_id and public.coaches_institution_team(p.team_id)))
  with check (exists (select 1 from public.institution_practices p where p.id = institution_practice_attendance.practice_id and public.coaches_institution_team(p.team_id)));

-- Gym: ve las clases y maneja reservas y asistencia de las clases que da.
drop policy if exists "Trainers view institution classes" on public.institution_classes;
create policy "Trainers view institution classes" on public.institution_classes for select
  using (public.my_institution_coach_id(institution_id) is not null);
drop policy if exists "Trainers manage own class bookings" on public.institution_class_bookings;
create policy "Trainers manage own class bookings" on public.institution_class_bookings
  using (exists (select 1 from public.institution_classes c where c.id = institution_class_bookings.class_id
                  and c.coach_id is not null and c.coach_id = public.my_institution_coach_id(c.institution_id)))
  with check (exists (select 1 from public.institution_classes c where c.id = institution_class_bookings.class_id
                  and c.coach_id is not null and c.coach_id = public.my_institution_coach_id(c.institution_id)));

-- Cuerpo médico y nutrición: ven la institución, los equipos y los jugadores (sus datos propios llegan después).
-- (institution_has_read_access ya incluye a todo el staff activo, así que lo cubren las reglas de 0040.)

-- ───────────────────────────── 7. Cobro de coaches ─────────────────────────────
-- Los atletas de una institución los paga la institución (su plan), no cuentan para el plan de coach
-- del dueño.
create or replace function public.coach_athlete_count(target_coach_id uuid)
returns bigint
language sql security definer set search_path = public as $$
  select count(*) from public.athletes where coach_id = target_coach_id and status = 'active' and institution_id is null;
$$;

-- ───────────────────────────── 8. Cierre de un agujero previo ─────────────────────────────
-- Las reglas originales ("Coach manages …") solo exigían firmar como uno mismo (coach_id = vos), sin
-- mirar de quién es el atleta: cualquier coach podía crearle sesiones, mensajes o notas a un atleta ajeno.
-- Ahora, al crear o modificar, el atleta tiene que ser uno que entrenás.
do $$
declare
  t text;
begin
  foreach t in array array['athlete_sessions', 'wellness_checkins', 'athlete_notes', 'messages']
  loop
    execute format('drop policy if exists "Coach manages %1$s" on public.%1$I', t);
    execute format(
      'create policy "Coach manages %1$s" on public.%1$I
         using (auth.uid() = coach_id)
         with check (auth.uid() = coach_id and public.can_train_athlete(athlete_id))', t);
  end loop;
end $$;

drop policy if exists "Coach manages notifications" on public.notifications;
create policy "Coach manages notifications" on public.notifications
  using (auth.uid() = coach_id)
  with check (auth.uid() = coach_id and (athlete_id is null or public.can_train_athlete(athlete_id)));

-- Programas: el programa tiene que ser tuyo y el atleta, uno que entrenás.
drop policy if exists "Coach manages program_assignments" on public.program_assignments;
create policy "Coach manages program_assignments" on public.program_assignments
  using (auth.uid() = coach_id)
  with check (auth.uid() = coach_id and public.can_train_athlete(athlete_id)
              and exists (select 1 from public.programs p where p.id = program_assignments.program_id and p.coach_id = auth.uid()));

-- Integrantes de equipos propios: solo atletas tuyos en equipos tuyos.
drop policy if exists "Coach manages team_members" on public.team_members;
create policy "Coach manages team_members" on public.team_members
  using (auth.uid() = coach_id)
  with check (auth.uid() = coach_id and public.can_train_athlete(athlete_id)
              and exists (select 1 from public.teams t where t.id = team_members.team_id and t.coach_id = auth.uid()));

-- Series y sesiones completadas que carga el coach: de sesiones de atletas que entrena.
drop policy if exists "Coach manages athlete_session_sets" on public.athlete_session_sets;
create policy "Coach manages athlete_session_sets" on public.athlete_session_sets
  using (auth.uid() = coach_id)
  with check (auth.uid() = coach_id and exists (select 1 from public.athlete_sessions s where s.id = athlete_session_sets.session_id and public.can_train_athlete(s.athlete_id)));
drop policy if exists "Coach manages session_completions" on public.session_completions;
create policy "Coach manages session_completions" on public.session_completions
  using (auth.uid() = coach_id)
  with check (auth.uid() = coach_id and exists (select 1 from public.athlete_sessions s where s.id = session_completions.session_id and public.can_train_athlete(s.athlete_id)));

-- ───────────────────────────── 9. El atleta y sus entrenadores ─────────────────────────────
-- Para la app del atleta (chat, "tu coach"): quiénes lo entrenan. Coach independiente: su coach.
-- Institución: los entrenadores/PF activos con cuenta de su equipo o asignados a él.
create or replace function public.my_trainers()
returns table (athlete_id uuid, coach_id uuid, full_name text, role text, institution_id uuid)
language sql security definer set search_path = public stable as $$
  select a.id, a.coach_id, coalesce(p.full_name, 'Tu coach'), 'coach'::text, null::uuid
    from public.athletes a left join public.profiles p on p.id = a.coach_id
   where a.auth_user_id = auth.uid() and a.institution_id is null
  union all
  select distinct a.id, c.auth_user_id, c.full_name, c.role, a.institution_id
    from public.athletes a
    join public.institution_members m on m.id = a.institution_member_id
    join public.institution_coaches c on c.institution_id = a.institution_id and c.status = 'active' and c.auth_user_id is not null
   where a.auth_user_id = auth.uid()
     and (c.id = m.coach_id
          or exists (select 1 from public.institution_team_staff ts where ts.team_id = m.team_id and ts.coach_id = c.id));
$$;
grant execute on function public.my_trainers() to authenticated;

-- ───────────────────────────── 10. Un solo login para socios/jugadores ─────────────────────────────
-- Entre por la app del atleta o por la de socio, la cuenta queda vinculada a las dos fichas.
create or replace function public.claim_athlete_profile()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.athletes
  set auth_user_id = auth.uid()
  where auth_user_id is null
    and email is not null
    and lower(email) = lower((select email from auth.users where id = auth.uid()));
  perform public.claim_institution_member();
end;
$$;
