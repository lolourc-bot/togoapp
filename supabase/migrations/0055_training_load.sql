-- Etapa 4 · Carga de entrenamiento.
--
-- Después de cada sesión y de cada partido el jugador marca del 1 al 10 qué tan duro fue (RPE). Carga = RPE ×
-- minutos. Con la carga de cada semana se compara la última semana contra el promedio de las 4 anteriores
-- (relación aguda:crónica) y se avisa cuando alguien la sube de golpe.
--
-- De paso, arregla algo que no andaba: el jugador no tenía permiso para marcar su sesión como completada ni para
-- guardar cómo se sintió (los cambios se perdían). Ahora lo hace con funciones que solo tocan SUS sesiones.

alter table public.session_completions add column if not exists rpe integer check (rpe between 1 and 10);
alter table public.institution_match_players add column if not exists rpe integer check (rpe between 1 and 10);

-- El jugador cierra su sesión: queda "done" y con su registro de completada (una sola vez).
create or replace function public.complete_my_session(p_session_id uuid, p_duration_seconds integer default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_coach uuid;
begin
  select s.coach_id into v_coach
    from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id
   where s.id = p_session_id and a.auth_user_id = auth.uid();
  if v_coach is null then raise exception 'No es tu sesión'; end if;
  update public.athlete_sessions set status = 'done' where id = p_session_id;
  if not exists (select 1 from public.session_completions where session_id = p_session_id) then
    insert into public.session_completions (coach_id, session_id, duration_seconds) values (v_coach, p_session_id, p_duration_seconds);
  end if;
end;
$$;

-- Qué tan duro fue (1–10) y cómo se sintió, sobre su propia sesión.
create or replace function public.rate_my_session(p_session_id uuid, p_rpe integer default null, p_feeling integer default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id
     where s.id = p_session_id and a.auth_user_id = auth.uid()
  ) then raise exception 'No es tu sesión'; end if;
  if p_rpe is not null and (p_rpe < 1 or p_rpe > 10) then raise exception 'RPE fuera de rango'; end if;
  update public.session_completions
     set rpe = coalesce(p_rpe, rpe), feeling = coalesce(p_feeling, feeling)
   where session_id = p_session_id;
end;
$$;

-- Qué tan duro fue un partido que jugó.
create or replace function public.rate_my_match(p_match_id uuid, p_rpe integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_rpe < 1 or p_rpe > 10 then raise exception 'RPE fuera de rango'; end if;
  update public.institution_match_players mp
     set rpe = p_rpe
    from public.athletes a
   where mp.match_id = p_match_id and mp.athlete_id = a.id and a.auth_user_id = auth.uid();
end;
$$;
grant execute on function public.complete_my_session(uuid, integer), public.rate_my_session(uuid, integer, integer),
  public.rate_my_match(uuid, integer) to authenticated;

-- Partidos que el jugador jugó hace poco y todavía no puntuó (para pedírselo en la app).
create or replace function public.my_unrated_matches(p_days integer default 4)
returns table (match_id uuid, match_date date, rival text, minutes integer)
language sql security definer set search_path = public stable as $$
  select mt.id, mt.match_date, mt.rival, mp.minutes
    from public.institution_match_players mp
    join public.institution_matches mt on mt.id = mp.match_id
    join public.athletes a on a.id = mp.athlete_id
   where a.auth_user_id = auth.uid() and mp.minutes > 0 and mp.rpe is null
     and mt.match_date between current_date - p_days and current_date
   order by mt.match_date desc;
$$;
grant execute on function public.my_unrated_matches(integer) to authenticated;

-- Carga por atleta y por semana (lunes a domingo), sesiones + partidos. Respeta los permisos de quien consulta.
-- Sesiones sin duración registrada usan los minutos planificados.
create or replace function public.athlete_weekly_load(p_athlete_ids uuid[], p_weeks integer default 6)
returns table (athlete_id uuid, week_start date, session_load integer, match_load integer, rated integer, unrated integer)
language sql stable set search_path = public as $$
  with since as (select (date_trunc('week', current_date)::date - (p_weeks - 1) * 7) as d),
  sessions as (
    select s.athlete_id, date_trunc('week', s.date::date)::date as wk,
           c.rpe, coalesce(nullif(c.duration_seconds, 0) / 60, s.minutes, 0) as mins
      from public.athlete_sessions s
      join public.session_completions c on c.session_id = s.id
     where s.athlete_id = any(p_athlete_ids) and s.date::date >= (select d from since)
  ),
  matches as (
    select mp.athlete_id, date_trunc('week', mt.match_date)::date as wk, mp.rpe, mp.minutes as mins
      from public.institution_match_players mp
      join public.institution_matches mt on mt.id = mp.match_id
     where mp.athlete_id = any(p_athlete_ids) and mp.minutes > 0 and mt.match_date >= (select d from since)
  ),
  allrows as (
    select athlete_id, wk, rpe, mins, 's' as kind from sessions
    union all
    select athlete_id, wk, rpe, mins, 'm' from matches
  )
  select athlete_id, wk,
         coalesce(sum(rpe * mins) filter (where kind = 's' and rpe is not null), 0)::integer,
         coalesce(sum(rpe * mins) filter (where kind = 'm' and rpe is not null), 0)::integer,
         count(*) filter (where rpe is not null)::integer,
         count(*) filter (where rpe is null)::integer
    from allrows
   group by athlete_id, wk;
$$;
grant execute on function public.athlete_weekly_load(uuid[], integer) to authenticated;

-- Ventanas móviles: carga de los últimos 7 días (aguda) y promedio semanal de los últimos 28 (crónica).
create or replace function public.athlete_load_window(p_athlete_ids uuid[])
returns table (athlete_id uuid, acute integer, chronic integer, unrated integer)
language sql stable set search_path = public as $$
  with rows as (
    select s.athlete_id, s.date::date as d, c.rpe, coalesce(nullif(c.duration_seconds, 0) / 60, s.minutes, 0) as mins
      from public.athlete_sessions s join public.session_completions c on c.session_id = s.id
     where s.athlete_id = any(p_athlete_ids) and s.date::date > current_date - 28
    union all
    select mp.athlete_id, mt.match_date, mp.rpe, mp.minutes
      from public.institution_match_players mp join public.institution_matches mt on mt.id = mp.match_id
     where mp.athlete_id = any(p_athlete_ids) and mp.minutes > 0 and mt.match_date > current_date - 28
  )
  select athlete_id,
         coalesce(sum(rpe * mins) filter (where d > current_date - 7 and rpe is not null), 0)::integer,
         round(coalesce(sum(rpe * mins) filter (where rpe is not null), 0) / 4.0)::integer,
         count(*) filter (where rpe is null and d > current_date - 7)::integer
    from rows
   group by athlete_id;
$$;
grant execute on function public.athlete_load_window(uuid[]) to authenticated;
