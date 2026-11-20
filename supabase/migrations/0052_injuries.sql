-- Etapa 1 · Lesiones (clubes).
--
-- El cuerpo médico (kinesiólogos y médicos) carga la lesión de un jugador, la fecha estimada de vuelta y la
-- evolución: notas fechadas, la fase de la vuelta a la competencia y qué trabajo tiene habilitado.
--   * Cuerpo médico y dueño/acceso completo: cargan y editan.
--   * Entrenadores y preparadores físicos del jugador: ven todo (lesión, evolución, fecha de vuelta), no editan.
--   * El jugador: ve su historial.
-- Las fases van de reposo a alta; "disponibilidad" es lo que ve el entrenador de un vistazo.

create table if not exists public.athlete_injuries (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  injury_date date not null default current_date,
  body_zone text not null,
  side text check (side in ('izquierda', 'derecha', 'ambas')),
  injury_type text,
  context text check (context in ('partido', 'entrenamiento', 'otro')),
  severity text check (severity in ('leve', 'moderada', 'grave')),
  diagnosis text,
  estimated_return date,
  phase text not null default 'reposo'
    check (phase in ('reposo', 'kinesiologia', 'diferenciado', 'campo_sin_contacto', 'campo_con_contacto', 'alta')),
  availability text not null default 'no_disponible' check (availability in ('no_disponible', 'limitado', 'disponible')),
  allowed_work text,
  returned_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists athlete_injuries_athlete_idx on public.athlete_injuries(athlete_id);
create index if not exists athlete_injuries_institution_idx on public.athlete_injuries(institution_id, phase);

create table if not exists public.athlete_injury_updates (
  id uuid primary key default gen_random_uuid(),
  injury_id uuid not null references public.athlete_injuries(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_name text,
  note text not null,
  phase text check (phase in ('reposo', 'kinesiologia', 'diferenciado', 'campo_sin_contacto', 'campo_con_contacto', 'alta')),
  allowed_work text,
  estimated_return date,
  created_at timestamptz not null default now()
);
create index if not exists athlete_injury_updates_injury_idx on public.athlete_injury_updates(injury_id, created_at);

alter table public.athlete_injuries enable row level security;
alter table public.athlete_injury_updates enable row level security;

-- Quién carga lesiones en una institución: dueño, acceso completo o cuerpo médico activo.
create or replace function public.can_manage_injuries(p_institution_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.institution_has_full_access(p_institution_id) or exists (
    select 1 from public.institution_staff s
     where s.institution_id = p_institution_id and s.auth_user_id = auth.uid()
       and s.status = 'active' and s.permission = 'medical'
  );
$$;

-- Quién ve una lesión: quien las carga, quien entrena al jugador y el propio jugador.
create or replace function public.can_view_injury(p_injury_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.athlete_injuries i join public.athletes a on a.id = i.athlete_id
     where i.id = p_injury_id
       and (public.can_manage_injuries(i.institution_id) or public.can_train_athlete(i.athlete_id) or a.auth_user_id = auth.uid())
  );
$$;
grant execute on function public.can_manage_injuries(uuid), public.can_view_injury(uuid) to authenticated;

drop policy if exists "View injuries" on public.athlete_injuries;
create policy "View injuries" on public.athlete_injuries for select using (public.can_view_injury(id));
drop policy if exists "Medical manages injuries" on public.athlete_injuries;
create policy "Medical manages injuries" on public.athlete_injuries
  using (public.can_manage_injuries(institution_id))
  with check (
    public.can_manage_injuries(institution_id)
    -- El jugador tiene que ser de esa institución.
    and exists (select 1 from public.athletes a where a.id = athlete_injuries.athlete_id and a.institution_id = athlete_injuries.institution_id)
  );

drop policy if exists "View injury updates" on public.athlete_injury_updates;
create policy "View injury updates" on public.athlete_injury_updates for select using (public.can_view_injury(injury_id));
drop policy if exists "Medical manages injury updates" on public.athlete_injury_updates;
create policy "Medical manages injury updates" on public.athlete_injury_updates
  using (exists (select 1 from public.athlete_injuries i where i.id = athlete_injury_updates.injury_id and public.can_manage_injuries(i.institution_id)))
  with check (exists (select 1 from public.athlete_injuries i where i.id = athlete_injury_updates.injury_id and public.can_manage_injuries(i.institution_id))
              and author_id = auth.uid());

-- Cada novedad actualiza la lesión (fase, trabajo habilitado, fecha estimada) y la disponibilidad que ve el
-- entrenador. Al llegar a "alta" queda disponible y con fecha de vuelta.
create or replace function public.apply_injury_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.athlete_injuries i
     set phase = coalesce(new.phase, i.phase),
         allowed_work = coalesce(new.allowed_work, i.allowed_work),
         estimated_return = coalesce(new.estimated_return, i.estimated_return),
         availability = case coalesce(new.phase, i.phase)
                          when 'alta' then 'disponible'
                          when 'campo_con_contacto' then 'limitado'
                          when 'campo_sin_contacto' then 'limitado'
                          when 'diferenciado' then 'limitado'
                          else 'no_disponible' end,
         returned_at = case when coalesce(new.phase, i.phase) = 'alta' then coalesce(i.returned_at, current_date) else null end,
         updated_at = now()
   where i.id = new.injury_id;
  return new;
end;
$$;
drop trigger if exists injury_update_apply on public.athlete_injury_updates;
create trigger injury_update_apply after insert on public.athlete_injury_updates
  for each row execute function public.apply_injury_update();

-- Aviso a quienes entrenan al jugador cuando se carga una lesión o cambia de fase.
create or replace function public.notify_injury_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_title text;
begin
  if tg_op = 'UPDATE' and new.phase is not distinct from old.phase then return new; end if;
  select coalesce(full_name, 'Un jugador') into v_name from public.athletes where id = new.athlete_id;
  v_title := case
    when tg_op = 'INSERT' then 'Lesión: ' || v_name
    when new.phase = 'alta' then 'Alta médica: ' || v_name
    else 'Evolución: ' || v_name end;
  insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
  select distinct c.auth_user_id, new.athlete_id, 'coach', 'injury', v_title,
         new.body_zone || coalesce(' · vuelve aprox. ' || to_char(new.estimated_return, 'DD/MM'), '')
    from public.athletes a
    join public.institution_members m on m.id = a.institution_member_id
    join public.institution_coaches c on c.institution_id = a.institution_id and c.status = 'active' and c.auth_user_id is not null
   where a.id = new.athlete_id
     and (c.id = m.coach_id or exists (select 1 from public.institution_team_staff ts where ts.team_id = m.team_id and ts.coach_id = c.id));
  return new;
end;
$$;
drop trigger if exists injury_change_notify on public.athlete_injuries;
create trigger injury_change_notify after insert or update of phase on public.athlete_injuries
  for each row execute function public.notify_injury_change();

-- La institución del jugador se completa sola.
create or replace function public.fill_injury_institution()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.institution_id is null then
    select institution_id into new.institution_id from public.athletes where id = new.athlete_id;
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
drop trigger if exists injury_fill_institution on public.athlete_injuries;
create trigger injury_fill_institution before insert on public.athlete_injuries
  for each row execute function public.fill_injury_institution();
