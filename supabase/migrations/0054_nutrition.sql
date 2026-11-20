-- Etapa 3 · Nutrición (clubes).
--
-- Los nutricionistas cargan mediciones periódicas de cada jugador (peso, % de grasa, masa muscular, suma de
-- pliegues, cintura) y pautas (plan, suplementación, objetivos).
--   * Cargan y editan: nutrición y dueño/acceso completo.
--   * Ven: además, quienes entrenan al jugador y el cuerpo médico; el jugador ve lo suyo.

create table if not exists public.athlete_measurements (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  measured_at date not null default current_date,
  weight_kg numeric(5, 2) check (weight_kg between 20 and 300),
  height_cm numeric(5, 1) check (height_cm between 80 and 250),
  body_fat_pct numeric(4, 1) check (body_fat_pct between 2 and 70),
  muscle_mass_kg numeric(5, 2) check (muscle_mass_kg between 5 and 150),
  skinfold_sum_mm numeric(5, 1) check (skinfold_sum_mm between 5 and 400),
  waist_cm numeric(5, 1) check (waist_cm between 30 and 200),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  author_name text,
  created_at timestamptz not null default now()
);
create index if not exists athlete_measurements_athlete_idx on public.athlete_measurements(athlete_id, measured_at desc);

create table if not exists public.athlete_nutrition_notes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  kind text not null default 'pauta' check (kind in ('pauta', 'suplementacion', 'objetivo', 'nota')),
  title text not null,
  body text,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  author_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists athlete_nutrition_notes_athlete_idx on public.athlete_nutrition_notes(athlete_id, created_at desc);

alter table public.athlete_measurements enable row level security;
alter table public.athlete_nutrition_notes enable row level security;

create or replace function public.can_manage_nutrition(p_institution_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.institution_has_full_access(p_institution_id) or exists (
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
         or public.can_train_athlete(a.id)
         or a.auth_user_id = auth.uid()
         or exists (select 1 from public.institution_staff s
                     where s.institution_id = a.institution_id and s.auth_user_id = auth.uid()
                       and s.status = 'active' and s.permission = 'medical')
       )
  );
$$;
grant execute on function public.can_manage_nutrition(uuid), public.can_view_nutrition(uuid) to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['athlete_measurements', 'athlete_nutrition_notes']
  loop
    execute format('drop policy if exists "View %1$s" on public.%1$I', t);
    execute format('create policy "View %1$s" on public.%1$I for select using (public.can_view_nutrition(athlete_id))', t);
    execute format('drop policy if exists "Nutrition manages %1$s" on public.%1$I', t);
    execute format(
      'create policy "Nutrition manages %1$s" on public.%1$I
         using (public.can_manage_nutrition(institution_id))
         with check (public.can_manage_nutrition(institution_id)
                     and exists (select 1 from public.athletes a where a.id = athlete_id and a.institution_id = %1$I.institution_id))', t);
  end loop;
end $$;

-- Institución y autor se completan solos.
create or replace function public.fill_nutrition_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.institution_id is null then
    select institution_id into new.institution_id from public.athletes where id = new.athlete_id;
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
drop trigger if exists measurements_fill_defaults on public.athlete_measurements;
create trigger measurements_fill_defaults before insert on public.athlete_measurements
  for each row execute function public.fill_nutrition_defaults();
drop trigger if exists nutrition_notes_fill_defaults on public.athlete_nutrition_notes;
create trigger nutrition_notes_fill_defaults before insert on public.athlete_nutrition_notes
  for each row execute function public.fill_nutrition_defaults();
