-- Pruebas de permisos · Etapa 0 (instituciones con atletas compartidos).
-- Se corre como postgres; `act(uid)` simula un usuario logueado (rol authenticated + auth.uid()).
\set ON_ERROR_STOP 1
set client_min_messages = warning;

create or replace function pg_temp.act(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.admin() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', false); end $$;

-- Usuarios ------------------------------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c0', 'indep@test'),     -- coach independiente
  ('00000000-0000-0000-0000-0000000000a1', 'club@test'),      -- dueño del club
  ('00000000-0000-0000-0000-0000000000e1', 'sub16@test'),     -- entrenador Sub-16
  ('00000000-0000-0000-0000-0000000000e2', 'primera@test'),   -- entrenador Primera
  ('00000000-0000-0000-0000-0000000000f1', 'pf@test'),        -- preparador físico (ambos equipos)
  ('00000000-0000-0000-0000-0000000000d1', 'medico@test'),
  ('00000000-0000-0000-0000-0000000000b1', 'nutri@test'),
  ('00000000-0000-0000-0000-0000000000cc', 'recep@test'),
  ('00000000-0000-0000-0000-000000000011', 'jugador1@test'),
  ('00000000-0000-0000-0000-0000000000a2', 'gym@test'),       -- dueño del gym
  ('00000000-0000-0000-0000-0000000000ee', 'profe@test');     -- entrenador del gym
insert into public.profiles (id, full_name) select id, email from auth.users;

-- Coach independiente con su atleta
insert into public.athletes (id, coach_id, full_name) values ('10000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000c0', 'Atleta indep');

-- Club
insert into public.institutions (id, owner_id, name, mode) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Club Test', 'club');
insert into public.institution_coaches (id, institution_id, full_name, email, role) values
  ('30000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-000000000001', 'Entrenador Sub16', 'sub16@test', 'coach'),
  ('30000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-000000000001', 'Entrenador Primera', 'primera@test', 'coach'),
  ('30000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-000000000001', 'PF', 'pf@test', 'pf');
insert into public.institution_teams (id, institution_id, name, coach_id) values
  ('40000000-0000-0000-0000-000000000016', '20000000-0000-0000-0000-000000000001', 'Sub-16', '30000000-0000-0000-0000-0000000000e1'),
  ('40000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Primera', null);
insert into public.institution_team_staff (team_id, coach_id) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-0000000000e2'),
  ('40000000-0000-0000-0000-000000000016', '30000000-0000-0000-0000-0000000000f1'),
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-0000000000f1'),
  ('40000000-0000-0000-0000-000000000016', '30000000-0000-0000-0000-0000000000e1');
insert into public.institution_members (id, institution_id, full_name, email, team_id) values
  ('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Jugador Sub16', 'jugador1@test', '40000000-0000-0000-0000-000000000016'),
  ('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'Jugador Primera', null, '40000000-0000-0000-0000-000000000001');
insert into public.institution_staff (institution_id, auth_user_id, email, permission, status) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'medico@test', 'medical', 'active'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 'nutri@test', 'nutrition', 'active'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000cc', 'recep@test', 'reception', 'active');
insert into public.institution_practices (id, institution_id, team_id, practice_date, start_time, end_time) values
  ('60000000-0000-0000-0000-000000000016', '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000016', '2026-12-01', '18:00', '19:30'),
  ('60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '2026-12-01', '20:00', '21:30');

-- Gym
insert into public.institutions (id, owner_id, name, mode) values ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a2', 'Gym Test', 'gym');
insert into public.institution_coaches (id, institution_id, full_name, email) values ('30000000-0000-0000-0000-0000000000ee', '20000000-0000-0000-0000-000000000002', 'Profe', 'profe@test');
insert into public.institution_members (id, institution_id, full_name, coach_id) values
  ('50000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-000000000002', 'Socio con profe', '30000000-0000-0000-0000-0000000000ee'),
  ('50000000-0000-0000-0000-000000000012', '20000000-0000-0000-0000-000000000002', 'Socio sin profe', null);

-- Helpers de prueba ----------------------------------------------------------------------------------------
create or replace function pg_temp.athlete_of(p_member uuid) returns uuid language sql as $$
  select id from public.athletes where institution_member_id = p_member $$;
create table pg_temp.results (n serial, name text, ok boolean, detail text);
grant all on pg_temp.results to authenticated;
grant usage on all sequences in schema pg_temp to authenticated;
create or replace function pg_temp.check(p_name text, p_ok boolean, p_detail text default null) returns void language sql as $$
  insert into pg_temp.results (name, ok, detail) values (p_name, coalesce(p_ok, false), p_detail) $$;
-- Intenta un SQL y devuelve true si no fue rechazado.
create or replace function pg_temp.try(p_sql text) returns boolean language plpgsql as $$
begin execute p_sql; return true; exception when others then return false; end $$;
-- Cuántas filas afecta un SQL (0 si RLS las filtró).
create or replace function pg_temp.affected(p_sql text) returns int language plpgsql as $$
declare n int; begin execute p_sql; get diagnostics n = row_count; return n; exception when others then return -1; end $$;

-- 1. Sincronización ---------------------------------------------------------------------------------------
select pg_temp.check('Se crea un atleta por cada socio/jugador', (select count(*) from public.athletes where institution_id is not null) = 4);
select pg_temp.check('El atleta del club pertenece al dueño del club',
  (select coach_id from public.athletes where id = pg_temp.athlete_of('50000000-0000-0000-0000-000000000001')) = '00000000-0000-0000-0000-0000000000a1');
select pg_temp.check('Cada equipo del club tiene su equipo de TOGO', (select count(*) from public.teams where institution_team_id is not null) = 2);
select pg_temp.check('Los jugadores quedan en su equipo de TOGO',
  exists (select 1 from public.team_members tm join public.teams t on t.id = tm.team_id
           where t.institution_team_id = '40000000-0000-0000-0000-000000000016' and tm.athlete_id = pg_temp.athlete_of('50000000-0000-0000-0000-000000000001')));
select pg_temp.check('Los atletas de la institución no cuentan para el plan de coach del dueño',
  public.coach_athlete_count('00000000-0000-0000-0000-0000000000a1') = 0);
update public.institution_members set full_name = 'Jugador Sub16 Renombrado' where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check('Cambiar el nombre del socio cambia el del atleta',
  (select full_name from public.athletes where id = pg_temp.athlete_of('50000000-0000-0000-0000-000000000001')) = 'Jugador Sub16 Renombrado');

-- 2. Cuentas de entrenadores -----------------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000e1'); select public.claim_institution_coach();
select pg_temp.act('00000000-0000-0000-0000-0000000000e2'); select public.claim_institution_coach();
select pg_temp.act('00000000-0000-0000-0000-0000000000f1'); select public.claim_institution_coach();
select pg_temp.act('00000000-0000-0000-0000-0000000000ee'); select public.claim_institution_coach();
select pg_temp.admin();
select pg_temp.check('Al iniciar sesión, el entrenador queda vinculado y activo',
  (select count(*) from public.institution_coaches where auth_user_id is not null and status = 'active') = 4);

-- 3. Qué atletas ve cada uno ------------------------------------------------------------------------------
create or replace function pg_temp.sees(p_user uuid, p_member uuid) returns boolean language plpgsql as $$
declare r boolean; begin
  perform pg_temp.act(p_user);
  select exists (select 1 from public.athletes where id = pg_temp.athlete_of(p_member)) into r;
  perform pg_temp.admin(); return r; end $$;
-- (athlete_of corre como admin dentro de la función de arriba? No: se evalúa con el rol activo; lo resolvemos antes)
create or replace function pg_temp.sees_id(p_user uuid, p_athlete uuid) returns boolean language plpgsql as $$
declare r boolean; begin
  perform pg_temp.act(p_user);
  select exists (select 1 from public.athletes where id = p_athlete) into r;
  perform pg_temp.admin(); return r; end $$;

do $$
declare
  j16 uuid := pg_temp.athlete_of('50000000-0000-0000-0000-000000000001');
  j1 uuid := pg_temp.athlete_of('50000000-0000-0000-0000-000000000002');
  s1 uuid := pg_temp.athlete_of('50000000-0000-0000-0000-000000000011');
  s2 uuid := pg_temp.athlete_of('50000000-0000-0000-0000-000000000012');
  indep uuid := '10000000-0000-0000-0000-0000000000a0';
begin
  perform pg_temp.check('Entrenador Sub-16 ve a su jugador', pg_temp.sees_id('00000000-0000-0000-0000-0000000000e1', j16));
  perform pg_temp.check('Entrenador Sub-16 NO ve al jugador de Primera', not pg_temp.sees_id('00000000-0000-0000-0000-0000000000e1', j1));
  perform pg_temp.check('El PF de los dos equipos ve a ambos jugadores', pg_temp.sees_id('00000000-0000-0000-0000-0000000000f1', j16) and pg_temp.sees_id('00000000-0000-0000-0000-0000000000f1', j1));
  perform pg_temp.check('El dueño del club ve a todos sus jugadores', pg_temp.sees_id('00000000-0000-0000-0000-0000000000a1', j16) and pg_temp.sees_id('00000000-0000-0000-0000-0000000000a1', j1));
  perform pg_temp.check('El cuerpo médico ve a los jugadores', pg_temp.sees_id('00000000-0000-0000-0000-0000000000d1', j16) and pg_temp.sees_id('00000000-0000-0000-0000-0000000000d1', j1));
  perform pg_temp.check('Nutrición ve a los jugadores', pg_temp.sees_id('00000000-0000-0000-0000-0000000000b1', j16));
  perform pg_temp.check('Recepción no ve los datos de entrenamiento', not pg_temp.sees_id('00000000-0000-0000-0000-0000000000cc', j16));
  perform pg_temp.check('Un coach independiente NO ve jugadores del club', not pg_temp.sees_id('00000000-0000-0000-0000-0000000000c0', j16));
  perform pg_temp.check('Un entrenador del club NO ve atletas de un coach independiente', not pg_temp.sees_id('00000000-0000-0000-0000-0000000000e1', indep));
  perform pg_temp.check('El coach independiente sigue viendo a su atleta', pg_temp.sees_id('00000000-0000-0000-0000-0000000000c0', indep));
  perform pg_temp.check('Gym: el profe ve al socio que tiene asignado', pg_temp.sees_id('00000000-0000-0000-0000-0000000000ee', s1));
  perform pg_temp.check('Gym: el profe NO ve al socio que no tiene asignado', not pg_temp.sees_id('00000000-0000-0000-0000-0000000000ee', s2));
  perform pg_temp.check('El entrenador de un club NO ve socios del gym', not pg_temp.sees_id('00000000-0000-0000-0000-0000000000e1', s1));
end $$;

-- 4. Sesiones y mensajes ----------------------------------------------------------------------------------
create table pg_temp.ids (k text primary key, v uuid);
insert into pg_temp.ids values ('j16', pg_temp.athlete_of('50000000-0000-0000-0000-000000000001')), ('j1', pg_temp.athlete_of('50000000-0000-0000-0000-000000000002'));
grant select on pg_temp.ids to authenticated;

-- En el club, las sesiones las arma el PF; el entrenador/a dirige (plantel, partidos, chat, seguimiento).
select pg_temp.act('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check('El PF le crea una sesión a su jugador',
  pg_temp.try(format($q$insert into public.athlete_sessions (id, coach_id, athlete_id, date, name, status) values ('70000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f1', %L, '2026-12-02', 'Fuerza', 'published')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('El PF NO puede firmar una sesión a nombre de otro',
  not pg_temp.try(format($q$insert into public.athlete_sessions (coach_id, athlete_id, date, name, status) values ('00000000-0000-0000-0000-0000000000a1', %L, '2026-12-02', 'X', 'draft')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador NO arma sesiones (eso es del PF)',
  not pg_temp.try(format($q$insert into public.athlete_sessions (coach_id, athlete_id, date, name, status) values ('00000000-0000-0000-0000-0000000000e1', %L, '2026-12-02', 'X', 'draft')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('El entrenador NO ve las sesiones del PF', not exists (select 1 from public.athlete_sessions where id = '70000000-0000-0000-0000-000000000001'));
select pg_temp.check('El entrenador NO puede crearle sesiones a un jugador de otro equipo',
  not pg_temp.try(format($q$insert into public.athlete_sessions (coach_id, athlete_id, date, name, status) values ('00000000-0000-0000-0000-0000000000e1', %L, '2026-12-02', 'X', 'draft')$q$, (select v from pg_temp.ids where k = 'j1'))));
select pg_temp.check('El entrenador le escribe a su jugador',
  pg_temp.try(format($q$insert into public.messages (coach_id, athlete_id, sender, body) values ('00000000-0000-0000-0000-0000000000e1', %L, 'coach', 'Hola')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('El entrenador ve a su jugador', exists (select 1 from public.athletes where id = (select v from pg_temp.ids where k = 'j16')));
select pg_temp.act('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check('El entrenador de Primera NO ve la sesión del jugador de Sub-16', not exists (select 1 from public.athlete_sessions where id = '70000000-0000-0000-0000-000000000001'));
select pg_temp.check('El entrenador de Primera NO puede editarla', pg_temp.affected($q$update public.athlete_sessions set name = 'hack' where id = '70000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check('El cuerpo médico NO crea sesiones de entrenamiento',
  not pg_temp.try(format($q$insert into public.athlete_sessions (coach_id, athlete_id, date, name, status) values ('00000000-0000-0000-0000-0000000000d1', %L, '2026-12-02', 'X', 'draft')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.act('00000000-0000-0000-0000-0000000000c0');
select pg_temp.check('El coach independiente NO ve sesiones del club', not exists (select 1 from public.athlete_sessions where id = '70000000-0000-0000-0000-000000000001'));

-- 5. El jugador -------------------------------------------------------------------------------------------
select pg_temp.admin();
select pg_temp.act('00000000-0000-0000-0000-000000000011'); select public.claim_institution_member();
select pg_temp.admin();
select pg_temp.check('Cuando el jugador crea su cuenta, su atleta queda vinculado',
  (select auth_user_id from public.athletes where id = (select v from pg_temp.ids where k = 'j16')) = '00000000-0000-0000-0000-000000000011');
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('El jugador ve la sesión que le armó su PF', exists (select 1 from public.athlete_sessions where id = '70000000-0000-0000-0000-000000000001'));
select pg_temp.check('El jugador ve el mensaje del entrenador', exists (select 1 from public.messages where coach_id = '00000000-0000-0000-0000-0000000000e1'));

select pg_temp.check('El jugador ve a sus entrenadores (el de su equipo y el PF)',
  (select string_agg(full_name || ':' || role, ',' order by full_name) from public.my_trainers()) = 'Entrenador Sub16:coach,PF:pf');

-- 6. Equipos y prácticas ----------------------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador ve su equipo de TOGO', exists (select 1 from public.teams where institution_team_id = '40000000-0000-0000-0000-000000000016'));
select pg_temp.check('El entrenador NO ve el equipo de TOGO de otro', not exists (select 1 from public.teams where institution_team_id = '40000000-0000-0000-0000-000000000001'));
select pg_temp.check('El entrenador edita su equipo del club', pg_temp.affected($q$update public.institution_teams set category = 'Juveniles' where id = '40000000-0000-0000-0000-000000000016'$q$) = 1);
select pg_temp.check('El entrenador NO edita un equipo ajeno', pg_temp.affected($q$update public.institution_teams set category = 'x' where id = '40000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.check('El entrenador edita las prácticas de su equipo', pg_temp.affected($q$update public.institution_practices set place = 'Cancha 2' where id = '60000000-0000-0000-0000-000000000016'$q$) = 1);
select pg_temp.check('El entrenador NO edita prácticas de otro equipo', pg_temp.affected($q$update public.institution_practices set place = 'x' where id = '60000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.check('El entrenador toma asistencia en su práctica',
  pg_temp.try($q$insert into public.institution_practice_attendance (practice_id, member_id, present) values ('60000000-0000-0000-0000-000000000016', '50000000-0000-0000-0000-000000000001', true)$q$));
select pg_temp.check('El entrenador ve solo los jugadores de su equipo', (select count(*) from public.institution_members) = 1);
select pg_temp.check('El entrenador NO puede crear socios', not pg_temp.try($q$insert into public.institution_members (institution_id, full_name) values ('20000000-0000-0000-0000-000000000001', 'x')$q$));
select pg_temp.check('El entrenador NO puede borrar jugadores', pg_temp.affected($q$delete from public.institution_members where id = '50000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.check('El entrenador NO ve la configuración de cobros', not exists (select 1 from public.institution_subscriptions));

-- 7. Cambios de equipo ------------------------------------------------------------------------------------
select pg_temp.admin();
update public.institution_members set team_id = '40000000-0000-0000-0000-000000000001' where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.check('Al pasar a Primera, el jugador cambia de equipo de TOGO',
  exists (select 1 from public.team_members tm join public.teams t on t.id = tm.team_id where t.institution_team_id = '40000000-0000-0000-0000-000000000001' and tm.athlete_id = (select v from pg_temp.ids where k = 'j16'))
  and not exists (select 1 from public.team_members tm join public.teams t on t.id = tm.team_id where t.institution_team_id = '40000000-0000-0000-0000-000000000016' and tm.athlete_id = (select v from pg_temp.ids where k = 'j16')));
select pg_temp.check('…y el entrenador de la Sub-16 deja de verlo', not pg_temp.sees_id('00000000-0000-0000-0000-0000000000e1', (select v from pg_temp.ids where k = 'j16')));
select pg_temp.check('…y el de Primera pasa a verlo', pg_temp.sees_id('00000000-0000-0000-0000-0000000000e2', (select v from pg_temp.ids where k = 'j16')));

-- 8. Baja del socio ---------------------------------------------------------------------------------------
delete from public.institution_members where id = '50000000-0000-0000-0000-000000000012';
select pg_temp.check('Si se borra un socio, se borra su atleta', not exists (select 1 from public.athletes where institution_member_id = '50000000-0000-0000-0000-000000000012'));

-- 9. Coaches independientes y atletas: todo sigue como antes ------------------------------------------------
select pg_temp.admin();
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a9', 'atleta-indep@test');
update public.athletes set auth_user_id = '00000000-0000-0000-0000-0000000000a9' where id = '10000000-0000-0000-0000-0000000000a0';
select pg_temp.act('00000000-0000-0000-0000-0000000000c0');
select pg_temp.check('Coach indep: crea sesión para su atleta',
  pg_temp.try($q$insert into public.athlete_sessions (id, coach_id, athlete_id, date, name, status) values ('70000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000c0', '10000000-0000-0000-0000-0000000000a0', '2026-12-02', 'Indep', 'published')$q$));
select pg_temp.check('Coach indep: NO puede crearle sesiones a un jugador del club',
  not pg_temp.try(format($q$insert into public.athlete_sessions (coach_id, athlete_id, date, name, status) values ('00000000-0000-0000-0000-0000000000c0', %L, '2026-12-02', 'X', 'draft')$q$, (select v from pg_temp.ids where k = 'j1'))));
select pg_temp.check('Coach indep: edita y borra sus sesiones',
  pg_temp.affected($q$update public.athlete_sessions set name = 'Indep 2' where id = '70000000-0000-0000-0000-0000000000a0'$q$) = 1);
select pg_temp.check('Coach indep: crea un equipo y suma a su atleta',
  pg_temp.try($q$insert into public.teams (id, coach_id, name) values ('80000000-0000-0000-0000-0000000000a0', '00000000-0000-0000-0000-0000000000c0', 'Mi grupo')$q$)
  and pg_temp.try($q$insert into public.team_members (coach_id, team_id, athlete_id) values ('00000000-0000-0000-0000-0000000000c0', '80000000-0000-0000-0000-0000000000a0', '10000000-0000-0000-0000-0000000000a0')$q$));
select pg_temp.check('Coach indep: NO puede meter a un jugador del club en su equipo',
  not pg_temp.try(format($q$insert into public.team_members (coach_id, team_id, athlete_id) values ('00000000-0000-0000-0000-0000000000c0', '80000000-0000-0000-0000-0000000000a0', %L)$q$, (select v from pg_temp.ids where k = 'j1'))));
select pg_temp.check('Coach indep: le escribe a su atleta y le deja una nota',
  pg_temp.try($q$insert into public.messages (coach_id, athlete_id, sender, body) values ('00000000-0000-0000-0000-0000000000c0', '10000000-0000-0000-0000-0000000000a0', 'coach', 'Hola')$q$)
  and pg_temp.try($q$insert into public.athlete_notes (coach_id, athlete_id, body) values ('00000000-0000-0000-0000-0000000000c0', '10000000-0000-0000-0000-0000000000a0', 'Nota')$q$));
select pg_temp.act('00000000-0000-0000-0000-0000000000a9');
select pg_temp.check('Atleta indep: ve su sesión', exists (select 1 from public.athlete_sessions where id = '70000000-0000-0000-0000-0000000000a0'));
select pg_temp.check('Atleta indep: completa la sesión',
  pg_temp.try($q$insert into public.session_completions (coach_id, session_id, feeling) values ('00000000-0000-0000-0000-0000000000c0', '70000000-0000-0000-0000-0000000000a0', 4)$q$));
select pg_temp.check('Atleta indep: carga su bienestar',
  pg_temp.try($q$insert into public.wellness_checkins (coach_id, athlete_id, date, energy) values ('00000000-0000-0000-0000-0000000000c0', '10000000-0000-0000-0000-0000000000a0', '2026-12-02', 4)$q$));
select pg_temp.check('Atleta indep: le responde al coach',
  pg_temp.try($q$insert into public.messages (coach_id, athlete_id, sender, body) values ('00000000-0000-0000-0000-0000000000c0', '10000000-0000-0000-0000-0000000000a0', 'athlete', 'Dale')$q$));
select pg_temp.check('Atleta indep: su coach es el de siempre', (select count(*) from public.my_trainers() where coach_id = '00000000-0000-0000-0000-0000000000c0') = 1);
select pg_temp.check('Atleta indep: NO ve nada del club', not exists (select 1 from public.athlete_sessions where id = '70000000-0000-0000-0000-000000000001'));
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('Jugador del club: le responde a su entrenador',
  pg_temp.try($q$insert into public.messages (coach_id, athlete_id, sender, body) select '00000000-0000-0000-0000-0000000000e1', id, 'athlete', 'Gracias' from public.athletes where auth_user_id = '00000000-0000-0000-0000-000000000011'$q$));

-- 10. Un jugador que entra por la app del atleta ---------------------------------------------------------
select pg_temp.admin();
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000022', 'jugador2@test');
insert into public.institution_members (id, institution_id, full_name, email, team_id) values
  ('50000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001', 'Jugador Nuevo', 'jugador2@test', '40000000-0000-0000-0000-000000000016');
select pg_temp.act('00000000-0000-0000-0000-000000000022'); select public.claim_athlete_profile(); select pg_temp.admin();
select pg_temp.check('Entrando por la app del atleta se vinculan el atleta y el socio',
  (select auth_user_id from public.athletes where institution_member_id = '50000000-0000-0000-0000-000000000003') = '00000000-0000-0000-0000-000000000022'
  and (select auth_user_id from public.institution_members where id = '50000000-0000-0000-0000-000000000003') = '00000000-0000-0000-0000-000000000022');
update public.institution_members set auth_user_id = null, full_name = 'Jugador Nuevo B' where id = '50000000-0000-0000-0000-000000000003';
select pg_temp.check('Editar al socio no le borra la cuenta al atleta',
  (select auth_user_id from public.athletes where institution_member_id = '50000000-0000-0000-0000-000000000003') = '00000000-0000-0000-0000-000000000022');

-- 11. Notificaciones (migración 0051) --------------------------------------------------------------------
select pg_temp.admin();
delete from public.notifications;
insert into public.athlete_sessions (id, coach_id, athlete_id, date, name, status)
  values ('70000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000f1', (select v from pg_temp.ids where k = 'j16'), '2026-12-03', 'Fuerza PF', 'published');
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('El jugador completa la sesión del PF',
  pg_temp.try($q$insert into public.session_completions (coach_id, session_id) values ('00000000-0000-0000-0000-0000000000a1', '70000000-0000-0000-0000-000000000099')$q$));
select pg_temp.admin();
select pg_temp.check('…y el aviso le llega al PF que la armó (no al dueño)',
  exists (select 1 from public.notifications where kind = 'done' and coach_id = '00000000-0000-0000-0000-0000000000f1')
  and not exists (select 1 from public.notifications where kind = 'done' and coach_id = '00000000-0000-0000-0000-0000000000a1'));
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.try($q$insert into public.messages (coach_id, athlete_id, sender, body) select '00000000-0000-0000-0000-0000000000e1', id, 'athlete', 'Consulta' from public.athletes where auth_user_id = '00000000-0000-0000-0000-000000000011'$q$);
select pg_temp.admin();
select pg_temp.check('El mensaje del jugador le avisa al entrenador de ese chat',
  exists (select 1 from public.notifications where kind = 'message' and coach_id = '00000000-0000-0000-0000-0000000000e1'));
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('El jugador escribe en el chat de su equipo',
  pg_temp.try($q$insert into public.team_messages (coach_id, team_id, sender_athlete_id, body)
    select t.coach_id, t.id, a.id, 'Hola equipo' from public.teams t, public.athletes a
     where t.institution_team_id = '40000000-0000-0000-0000-000000000001' and a.auth_user_id = '00000000-0000-0000-0000-000000000011'$q$));
select pg_temp.admin();
select pg_temp.check('…y les llega a los dos a cargo de Primera (entrenador y PF)',
  (select count(distinct coach_id) from public.notifications where kind = 'teamMessage' and audience = 'coach'
     and coach_id in ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000f1')) = 2);
select pg_temp.check('…y al resto de los integrantes del equipo',
  exists (select 1 from public.notifications where kind = 'teamMessage' and audience = 'athlete'));

-- 12. Lesiones (migración 0052) --------------------------------------------------------------------------
-- A esta altura el "jugador Sub-16" (j16) está en Primera: lo entrenan el de Primera (e2) y el PF (f1).
select pg_temp.admin();
delete from public.notifications;
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check('El cuerpo médico carga una lesión',
  pg_temp.try(format($q$insert into public.athlete_injuries (id, athlete_id, body_zone, side, severity, diagnosis, estimated_return)
    values ('90000000-0000-0000-0000-000000000001', %L, 'Isquiotibial', 'derecha', 'moderada', 'Desgarro grado 1', '2026-12-20')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('…y le carga una evolución',
  pg_temp.try($q$insert into public.athlete_injury_updates (injury_id, author_id, author_name, note, phase, allowed_work)
    values ('90000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'Médico', 'Sin dolor al caminar', 'diferenciado', 'Trote suave 15 min')$q$));
select pg_temp.admin();
select pg_temp.check('La evolución actualiza la fase y la disponibilidad',
  (select phase || '/' || availability from public.athlete_injuries where id = '90000000-0000-0000-0000-000000000001') = 'diferenciado/limitado');
select pg_temp.check('A los entrenadores del jugador les llega el aviso',
  (select count(distinct coach_id) from public.notifications where kind = 'injury'
     and coach_id in ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000f1')) = 2);
select pg_temp.act('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check('El entrenador ve la lesión y su evolución',
  exists (select 1 from public.athlete_injuries where id = '90000000-0000-0000-0000-000000000001')
  and exists (select 1 from public.athlete_injury_updates where injury_id = '90000000-0000-0000-0000-000000000001'));
select pg_temp.check('El entrenador NO puede editar la lesión',
  pg_temp.affected($q$update public.athlete_injuries set diagnosis = 'x' where id = '90000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.check('El entrenador NO puede cargar evoluciones',
  not pg_temp.try($q$insert into public.athlete_injury_updates (injury_id, author_id, note) values ('90000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000e2', 'x')$q$));
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador de otro equipo NO ve la lesión', not exists (select 1 from public.athlete_injuries where id = '90000000-0000-0000-0000-000000000001'));
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.check('Nutrición NO ve las lesiones', not exists (select 1 from public.athlete_injuries));
select pg_temp.act('00000000-0000-0000-0000-0000000000cc');
select pg_temp.check('Recepción NO ve las lesiones', not exists (select 1 from public.athlete_injuries));
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('El jugador ve su historial de lesiones', exists (select 1 from public.athlete_injuries where id = '90000000-0000-0000-0000-000000000001'));
select pg_temp.check('El jugador NO puede editarlo', pg_temp.affected($q$update public.athlete_injuries set phase = 'alta' where id = '90000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000c0');
select pg_temp.check('Un coach independiente NO ve lesiones del club', not exists (select 1 from public.athlete_injuries));
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select pg_temp.check('El dueño de otra institución NO ve lesiones del club', not exists (select 1 from public.athlete_injuries));
select pg_temp.check('…ni puede cargarle una lesión a un jugador ajeno',
  not pg_temp.try(format($q$insert into public.athlete_injuries (institution_id, athlete_id, body_zone) values ('20000000-0000-0000-0000-000000000002', %L, 'x')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check('El médico da el alta',
  pg_temp.try($q$insert into public.athlete_injury_updates (injury_id, author_id, note, phase) values ('90000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 'Alta', 'alta')$q$));
select pg_temp.admin();
select pg_temp.check('…y queda disponible con fecha de vuelta',
  (select availability = 'disponible' and returned_at is not null from public.athlete_injuries where id = '90000000-0000-0000-0000-000000000001'));

-- 13. Partidos y minutos (migración 0053) ----------------------------------------------------------------
-- j16 juega en Primera (e2 entrenador, f1 PF).
select pg_temp.act('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check('El entrenador carga un partido de su equipo',
  pg_temp.try($q$insert into public.institution_matches (id, team_id, match_date, rival, duration_minutes, our_score, rival_score)
    values ('a0000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '2026-11-29', 'Club Rival', 90, 2, 1)$q$));
select pg_temp.check('…y los minutos de su jugador',
  pg_temp.try(format($q$insert into public.institution_match_players (match_id, athlete_id, started, minute_out, minutes)
    values ('a0000000-0000-0000-0000-000000000001', %L, true, 70, 70)$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('Los minutos se cuentan',
  (select matches || '/' || starts || '/' || minutes from public.athlete_match_stats(array[(select v from pg_temp.ids where k = 'j16')])) = '1/1/70');
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador de otro equipo NO carga partidos de Primera',
  not pg_temp.try($q$insert into public.institution_matches (team_id, match_date, rival) values ('40000000-0000-0000-0000-000000000001', '2026-11-29', 'x')$q$));
select pg_temp.check('…ni ve sus partidos', not exists (select 1 from public.institution_matches where id = 'a0000000-0000-0000-0000-000000000001'));
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check('El cuerpo médico ve los minutos (carga)', exists (select 1 from public.institution_match_players where match_id = 'a0000000-0000-0000-0000-000000000001'));
select pg_temp.check('…pero no los edita', pg_temp.affected($q$update public.institution_match_players set minutes = 1 where match_id = 'a0000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('El jugador ve sus partidos y minutos',
  (select minutes from public.athlete_match_stats(array[(select id from public.athletes where auth_user_id = '00000000-0000-0000-0000-000000000011')])) = 70);
select pg_temp.check('El jugador NO edita sus minutos', pg_temp.affected($q$update public.institution_match_players set minutes = 90$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000c0');
select pg_temp.check('Un coach independiente NO ve partidos del club', not exists (select 1 from public.institution_matches));
select pg_temp.act('00000000-0000-0000-0000-0000000000ee');
select pg_temp.check('El profe del gym NO puede cargarle minutos a un jugador del club en su partido',
  not pg_temp.try(format($q$insert into public.institution_match_players (match_id, athlete_id, minutes) values ('a0000000-0000-0000-0000-000000000001', %L, 10)$q$, (select v from pg_temp.ids where k = 'j16'))));

-- 14. Nutrición (migración 0054) -------------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.check('Nutrición carga una medición',
  pg_temp.try(format($q$insert into public.athlete_measurements (athlete_id, measured_at, weight_kg, body_fat_pct) values (%L, '2026-11-20', 72.4, 12.5)$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('…y una pauta',
  pg_temp.try(format($q$insert into public.athlete_nutrition_notes (athlete_id, kind, title, body) values (%L, 'pauta', 'Hidratación', '500 ml antes de entrenar')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.act('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check('El entrenador ve la nutrición de su jugador', exists (select 1 from public.athlete_measurements) and exists (select 1 from public.athlete_nutrition_notes));
select pg_temp.check('…pero no la edita', pg_temp.affected($q$update public.athlete_measurements set weight_kg = 80$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador de otro equipo NO ve su nutrición', not exists (select 1 from public.athlete_measurements));
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check('El cuerpo médico ve la nutrición', exists (select 1 from public.athlete_measurements));
select pg_temp.check('…pero no la carga',
  not pg_temp.try(format($q$insert into public.athlete_measurements (athlete_id, weight_kg) values (%L, 70)$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('El jugador ve su nutrición', exists (select 1 from public.athlete_measurements) and exists (select 1 from public.athlete_nutrition_notes));
select pg_temp.check('El jugador NO la edita', pg_temp.affected($q$update public.athlete_nutrition_notes set title = 'x'$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000cc');
select pg_temp.check('Recepción NO ve la nutrición', not exists (select 1 from public.athlete_measurements));
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select pg_temp.check('El dueño de otra institución NO ve ni carga',
  not exists (select 1 from public.athlete_measurements)
  and not pg_temp.try(format($q$insert into public.athlete_measurements (institution_id, athlete_id, weight_kg) values ('20000000-0000-0000-0000-000000000002', %L, 70)$q$, (select v from pg_temp.ids where k = 'j16'))));

-- 15. Carga (migración 0055) -----------------------------------------------------------------------------
select pg_temp.admin();
insert into public.athlete_sessions (id, coach_id, athlete_id, date, name, status, minutes)
  values ('70000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000e2', (select v from pg_temp.ids where k = 'j16'), current_date, 'Fuerza', 'published', 60);
update public.institution_matches set match_date = current_date - 1 where id = 'a0000000-0000-0000-0000-000000000001';
select pg_temp.act('00000000-0000-0000-0000-000000000011');
select pg_temp.check('El jugador completa su sesión', pg_temp.try($q$select public.complete_my_session('70000000-0000-0000-0000-0000000000c1', 3000)$q$));
select pg_temp.check('…y la puntúa (qué tan duro + cómo se sintió)', pg_temp.try($q$select public.rate_my_session('70000000-0000-0000-0000-0000000000c1', 7, 3)$q$));
select pg_temp.check('Le aparece el partido de ayer para puntuar', exists (select 1 from public.my_unrated_matches() where match_id = 'a0000000-0000-0000-0000-000000000001'));
select pg_temp.check('…y lo puntúa', pg_temp.try($q$select public.rate_my_match('a0000000-0000-0000-0000-000000000001', 8)$q$));
select pg_temp.check('El jugador NO puede cerrar sesiones ajenas', not pg_temp.try($q$select public.complete_my_session('70000000-0000-0000-0000-0000000000a0')$q$));
select pg_temp.admin();
select pg_temp.check('La sesión queda completada con su RPE',
  (select s.status || '/' || c.rpe || '/' || c.feeling from public.athlete_sessions s join public.session_completions c on c.session_id = s.id where s.id = '70000000-0000-0000-0000-0000000000c1') = 'done/7/3');
select pg_temp.act('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check('El entrenador ve la carga: sesión 7×50 + partido 8×70',
  (select sum(session_load) || '+' || sum(match_load) from public.athlete_weekly_load(array[(select v from pg_temp.ids where k = 'j16')])) = '350+560');
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador de otro equipo NO ve esa carga',
  coalesce((select sum(session_load + match_load) from public.athlete_weekly_load(array[(select v from pg_temp.ids where k = 'j16')])), 0) = 0);

select pg_temp.act('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check('Ventana de carga: últimos 7 días = 910',
  (select acute from public.athlete_load_window(array[(select v from pg_temp.ids where k = 'j16')])) = 910);

-- 16. Plantel y puestos (migración 0056) -----------------------------------------------------------------
select pg_temp.admin();
insert into public.institution_members (id, institution_id, full_name, email) values
  ('50000000-0000-0000-0000-0000000000f0', '20000000-0000-0000-0000-000000000001', 'Jugador sin equipo', 'libre@test');
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador da de alta un jugador nuevo en su equipo',
  pg_temp.try($q$insert into public.institution_members (id, institution_id, full_name, email, team_id, position)
    values ('50000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-000000000001', 'Nuevo', 'nuevo@test', '40000000-0000-0000-0000-000000000016', 'Pilar')$q$));
select pg_temp.check('El entrenador ve a los jugadores del club sin equipo', exists (select 1 from public.institution_members where id = '50000000-0000-0000-0000-0000000000f0'));
select pg_temp.check('…y puede sumarlos a su equipo',
  pg_temp.affected($q$update public.institution_members set team_id = '40000000-0000-0000-0000-000000000016' where id = '50000000-0000-0000-0000-0000000000f0'$q$) = 1);
select pg_temp.check('Le cambia el puesto a un jugador suyo',
  pg_temp.affected($q$update public.institution_members set position = 'Hooker' where id = '50000000-0000-0000-0000-0000000000f0'$q$) = 1);
select pg_temp.check('Lo saca del equipo',
  pg_temp.affected($q$update public.institution_members set team_id = null where id = '50000000-0000-0000-0000-0000000000f0'$q$) = 1);
select pg_temp.check('NO puede meter jugadores en un equipo ajeno',
  pg_temp.affected($q$update public.institution_members set team_id = '40000000-0000-0000-0000-000000000001' where id = '50000000-0000-0000-0000-0000000000f0'$q$) <= 0);
select pg_temp.check('NO puede dar de alta jugadores en un equipo ajeno',
  not pg_temp.try($q$insert into public.institution_members (institution_id, full_name, team_id) values ('20000000-0000-0000-0000-000000000001', 'x', '40000000-0000-0000-0000-000000000001')$q$));
select pg_temp.check('NO puede borrar jugadores', pg_temp.affected($q$delete from public.institution_members where id = '50000000-0000-0000-0000-0000000000f1'$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check('El PF NO maneja el plantel',
  not pg_temp.try($q$insert into public.institution_members (institution_id, full_name, team_id) values ('20000000-0000-0000-0000-000000000001', 'x', '40000000-0000-0000-0000-000000000016')$q$));
select pg_temp.admin();
select pg_temp.check('El jugador nuevo tiene su atleta de TOGO en el equipo',
  exists (select 1 from public.athletes a join public.team_members tm on tm.athlete_id = a.id join public.teams t on t.id = tm.team_id
           where a.institution_member_id = '50000000-0000-0000-0000-0000000000f1' and t.institution_team_id = '40000000-0000-0000-0000-000000000016'));
select pg_temp.act('00000000-0000-0000-0000-0000000000e2');
select pg_temp.check('El entrenador ve el bienestar de sus jugadores (sin sesiones)',
  pg_temp.try($q$select count(*) from public.wellness_checkins$q$));

-- 17. Divisiones (migración 0057) ------------------------------------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador crea divisiones en su categoría',
  pg_temp.try($q$insert into public.institution_team_divisions (id, team_id, name) values
    ('d0000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-000000000016', 'A'),
    ('d0000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-000000000016', 'B')$q$));
select pg_temp.check('…y le asigna la división a un jugador',
  pg_temp.affected($q$update public.institution_members set division_id = 'd0000000-0000-0000-0000-00000000000b' where id = '50000000-0000-0000-0000-0000000000f1'$q$) = 1);
select pg_temp.check('NO crea divisiones en una categoría ajena',
  not pg_temp.try($q$insert into public.institution_team_divisions (team_id, name) values ('40000000-0000-0000-0000-000000000001', 'A')$q$));
select pg_temp.act('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check('El PF ve las divisiones', (select count(*) from public.institution_team_divisions where team_id = '40000000-0000-0000-0000-000000000016') = 2);
select pg_temp.check('El PF NO las edita', pg_temp.affected($q$update public.institution_team_divisions set name = 'Z'$q$) = 0);
select pg_temp.admin();
update public.institution_members set team_id = '40000000-0000-0000-0000-000000000001' where id = '50000000-0000-0000-0000-0000000000f1';
select pg_temp.check('Al cambiar de categoría, el jugador pierde la división vieja',
  (select division_id from public.institution_members where id = '50000000-0000-0000-0000-0000000000f1') is null);

-- 18. El PF ve partidos y prácticas pero no los carga (migración 0058) -----------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000f1');
select pg_temp.check('El PF ve los partidos de su equipo', exists (select 1 from public.institution_matches where id = 'a0000000-0000-0000-0000-000000000001'));
select pg_temp.check('El PF NO carga partidos',
  not pg_temp.try($q$insert into public.institution_matches (team_id, match_date, rival) values ('40000000-0000-0000-0000-000000000001', '2026-12-10', 'x')$q$));
select pg_temp.check('El PF NO edita minutos', pg_temp.affected($q$update public.institution_match_players set minutes = 1$q$) = 0);
select pg_temp.check('El PF ve las prácticas', exists (select 1 from public.institution_practices where team_id = '40000000-0000-0000-0000-000000000016'));
select pg_temp.check('El PF NO carga prácticas',
  not pg_temp.try($q$insert into public.institution_practices (institution_id, team_id, practice_date, start_time, end_time) values ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000016', '2026-12-10', '18:00', '19:00')$q$));
select pg_temp.check('El PF NO edita prácticas', pg_temp.affected($q$update public.institution_practices set place = 'x' where team_id = '40000000-0000-0000-0000-000000000016'$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000e1');
select pg_temp.check('El entrenador sí carga prácticas',
  pg_temp.try($q$insert into public.institution_practices (institution_id, team_id, practice_date, start_time, end_time) values ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000016', '2026-12-10', '18:00', '19:00')$q$));

-- 19. Lesiones: solo el cuerpo médico carga (migración 0059) --------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.check('El club ve las lesiones', exists (select 1 from public.athlete_injuries where id = '90000000-0000-0000-0000-000000000001'));
select pg_temp.check('El club NO carga lesiones',
  not pg_temp.try(format($q$insert into public.athlete_injuries (athlete_id, body_zone) values (%L, 'Rodilla')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('El club NO edita lesiones', pg_temp.affected($q$update public.athlete_injuries set diagnosis = 'x' where id = '90000000-0000-0000-0000-000000000001'$q$) = 0);
select pg_temp.act('00000000-0000-0000-0000-0000000000d1');
select pg_temp.check('El cuerpo médico sigue cargando lesiones',
  pg_temp.try(format($q$insert into public.athlete_injuries (athlete_id, body_zone) values (%L, 'Tobillo')$q$, (select v from pg_temp.ids where k = 'j16'))));

-- 20. Nutrición: solo nutricionistas cargan (migración 0060) ---------------------------------------------
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.check('El club ve la nutrición', exists (select 1 from public.athlete_measurements));
select pg_temp.check('El club NO carga mediciones',
  not pg_temp.try(format($q$insert into public.athlete_measurements (athlete_id, weight_kg) values (%L, 70)$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.check('El club NO carga pautas',
  not pg_temp.try(format($q$insert into public.athlete_nutrition_notes (athlete_id, title) values (%L, 'x')$q$, (select v from pg_temp.ids where k = 'j16'))));
select pg_temp.act('00000000-0000-0000-0000-0000000000b1');
select pg_temp.check('El nutricionista sigue cargando',
  pg_temp.try(format($q$insert into public.athlete_measurements (athlete_id, weight_kg) values (%L, 71)$q$, (select v from pg_temp.ids where k = 'j16'))));

-- 21. "Me invitó un club" (migración 0061) ---------------------------------------------------------------
select pg_temp.admin();
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b9', 'kine@test');
insert into public.institution_staff (institution_id, email, permission) values ('20000000-0000-0000-0000-000000000001', 'kine@test', 'medical');
select pg_temp.act('00000000-0000-0000-0000-0000000000b9');
select pg_temp.check('Una kinesióloga invitada entra con su mail y queda vinculada como cuerpo médico',
  (select staff and not coach and not member from public.claim_my_invitations()));
select pg_temp.check('…y ya puede ver las lesiones', exists (select 1 from public.athlete_injuries));
select pg_temp.admin();
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b8', 'libre@test');
select pg_temp.act('00000000-0000-0000-0000-0000000000b8');
select pg_temp.check('Un jugador invitado queda vinculado y va a la app de club',
  (select member and member_mode = 'club' from public.claim_my_invitations()));

-- Resultado -----------------------------------------------------------------------------------------------
select pg_temp.admin();
\pset format aligned
select case when ok then '✓' else '✗' end as " ", name as prueba, coalesce(detail, '') as detalle from pg_temp.results order by n;
select count(*) filter (where ok) || ' de ' || count(*) || ' pruebas OK' as resultado from pg_temp.results;
