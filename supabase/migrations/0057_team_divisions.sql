-- Divisiones dentro de una categoría (M16 → A, B, C).
--
-- Cada equipo del club puede tener divisiones. El jugador está en la categoría (M16) y, opcionalmente, en una
-- división, que se cambia con un toque (los chicos rotan entre A y B). Los partidos se cargan por división
-- ("M16B vs San Isidro"); las prácticas pueden ser de toda la categoría o de una división. El cuerpo técnico de la
-- categoría ve y maneja todas sus divisiones.

create table if not exists public.institution_team_divisions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.institution_teams(id) on delete cascade,
  name text not null,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (team_id, name)
);
alter table public.institution_team_divisions enable row level security;

alter table public.institution_members add column if not exists division_id uuid references public.institution_team_divisions(id) on delete set null;
alter table public.institution_matches add column if not exists division_id uuid references public.institution_team_divisions(id) on delete set null;
alter table public.institution_practices add column if not exists division_id uuid references public.institution_team_divisions(id) on delete set null;

-- Ver divisiones: quien ve el equipo (club, cuerpo técnico, staff) y sus jugadores.
drop policy if exists "View team divisions" on public.institution_team_divisions;
create policy "View team divisions" on public.institution_team_divisions for select
  using (exists (
    select 1 from public.institution_teams t
     where t.id = institution_team_divisions.team_id
       and (public.institution_has_read_access(t.institution_id) or public.coaches_institution_team(t.id)
            or exists (select 1 from public.institution_members m where m.team_id = t.id and m.auth_user_id = auth.uid()))
  ));
-- Crear / renombrar / borrar: el club o el entrenador/a de la categoría.
drop policy if exists "Manage team divisions" on public.institution_team_divisions;
create policy "Manage team divisions" on public.institution_team_divisions
  using (exists (select 1 from public.institution_teams t where t.id = institution_team_divisions.team_id
                  and (public.institution_has_full_access(t.institution_id) or public.leads_institution_team(t.id))))
  with check (exists (select 1 from public.institution_teams t where t.id = institution_team_divisions.team_id
                       and (public.institution_has_full_access(t.institution_id) or public.leads_institution_team(t.id))));

-- La división tiene que ser del mismo equipo; si el jugador cambia de equipo, pierde la división.
create or replace function public.keep_member_division_consistent()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.division_id is not null and (
       new.team_id is null
       or not exists (select 1 from public.institution_team_divisions d where d.id = new.division_id and d.team_id = new.team_id)
     ) then
    new.division_id := null;
  end if;
  return new;
end;
$$;
drop trigger if exists member_division_consistent on public.institution_members;
create trigger member_division_consistent before insert or update of team_id, division_id on public.institution_members
  for each row execute function public.keep_member_division_consistent();
