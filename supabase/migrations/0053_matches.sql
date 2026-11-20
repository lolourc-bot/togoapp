-- Etapa 2 · Partidos y minutos (clubes).
--
-- El entrenador de un equipo carga cada partido (rival, fecha, resultado) y, por jugador, si fue convocado, si fue
-- titular y en qué minuto entró y salió. Con eso se cuentan partidos jugados, titularidades y minutos.
--   * Cargan y editan: los entrenadores/PF a cargo del equipo y el dueño/acceso completo.
--   * Ven: además, el cuerpo médico (para la carga) y el jugador (sus propios minutos y los partidos de su equipo).

create table if not exists public.institution_matches (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  team_id uuid not null references public.institution_teams(id) on delete cascade,
  match_date date not null,
  kickoff time,
  rival text not null,
  competition text,
  venue text check (venue in ('local', 'visitante', 'neutral')),
  duration_minutes integer not null default 90 check (duration_minutes between 1 and 300),
  our_score integer check (our_score >= 0),
  rival_score integer check (rival_score >= 0),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists institution_matches_team_idx on public.institution_matches(team_id, match_date desc);

create table if not exists public.institution_match_players (
  match_id uuid not null references public.institution_matches(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  called_up boolean not null default true,
  started boolean not null default false,
  minute_in integer check (minute_in >= 0),
  minute_out integer check (minute_out >= 0),
  minutes integer not null default 0 check (minutes between 0 and 300),
  primary key (match_id, athlete_id)
);
create index if not exists institution_match_players_athlete_idx on public.institution_match_players(athlete_id);

alter table public.institution_matches enable row level security;
alter table public.institution_match_players enable row level security;

-- Cargar partidos de un equipo: sus entrenadores/PF o el dueño/acceso completo.
create or replace function public.can_manage_team_matches(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.coaches_institution_team(p_team_id) or exists (
    select 1 from public.institution_teams t where t.id = p_team_id and public.institution_has_full_access(t.institution_id)
  );
$$;

-- Ver partidos: quien los carga, el cuerpo médico del club y los jugadores del equipo.
create or replace function public.can_view_team_matches(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.can_manage_team_matches(p_team_id)
    or exists (
      select 1 from public.institution_teams t join public.institution_staff s on s.institution_id = t.institution_id
       where t.id = p_team_id and s.auth_user_id = auth.uid() and s.status = 'active' and s.permission = 'medical'
    )
    or exists (
      select 1 from public.institution_members m
       where m.team_id = p_team_id and m.auth_user_id = auth.uid()
    );
$$;
grant execute on function public.can_manage_team_matches(uuid), public.can_view_team_matches(uuid) to authenticated;

drop policy if exists "View matches" on public.institution_matches;
create policy "View matches" on public.institution_matches for select using (public.can_view_team_matches(team_id));
drop policy if exists "Coaches manage matches" on public.institution_matches;
create policy "Coaches manage matches" on public.institution_matches
  using (public.can_manage_team_matches(team_id))
  with check (
    public.can_manage_team_matches(team_id)
    and exists (select 1 from public.institution_teams t where t.id = institution_matches.team_id and t.institution_id = institution_matches.institution_id)
  );

drop policy if exists "View match players" on public.institution_match_players;
create policy "View match players" on public.institution_match_players for select
  using (
    exists (select 1 from public.institution_matches mt where mt.id = institution_match_players.match_id and public.can_view_team_matches(mt.team_id))
    -- Un jugador que cambió de equipo sigue viendo sus minutos de antes.
    or exists (select 1 from public.athletes a where a.id = institution_match_players.athlete_id and a.auth_user_id = auth.uid())
  );
drop policy if exists "Coaches manage match players" on public.institution_match_players;
create policy "Coaches manage match players" on public.institution_match_players
  using (exists (select 1 from public.institution_matches mt where mt.id = institution_match_players.match_id and public.can_manage_team_matches(mt.team_id)))
  with check (
    exists (
      select 1 from public.institution_matches mt join public.athletes a on a.id = institution_match_players.athlete_id
       where mt.id = institution_match_players.match_id and public.can_manage_team_matches(mt.team_id)
         and a.institution_id = mt.institution_id
    )
  );

-- La institución y el autor se completan solos.
create or replace function public.fill_match_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.institution_id is null then
    select institution_id into new.institution_id from public.institution_teams where id = new.team_id;
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
drop trigger if exists match_fill_defaults on public.institution_matches;
create trigger match_fill_defaults before insert on public.institution_matches
  for each row execute function public.fill_match_defaults();

-- Partidos, titularidades y minutos por jugador (para la ficha, el equipo y la carga).
create or replace function public.athlete_match_stats(p_athlete_ids uuid[], p_since date default null)
returns table (athlete_id uuid, matches integer, starts integer, minutes integer, last_match date)
language sql stable set search_path = public as $$
  select mp.athlete_id,
         count(*) filter (where mp.minutes > 0)::integer,
         count(*) filter (where mp.started)::integer,
         coalesce(sum(mp.minutes), 0)::integer,
         max(mt.match_date)
    from public.institution_match_players mp
    join public.institution_matches mt on mt.id = mp.match_id
   where mp.athlete_id = any(p_athlete_ids) and (p_since is null or mt.match_date >= p_since)
   group by mp.athlete_id;
$$;
grant execute on function public.athlete_match_stats(uuid[], date) to authenticated;
