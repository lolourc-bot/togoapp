-- Clases que se repiten, como en Google Calendar: una "serie" guarda la clase modelo, los días de la semana y hasta
-- cuándo (o indefinidamente, hasta nuevo aviso). Las clases de cada día se generan a partir de la serie; las
-- indefinidas se van generando solas unas semanas para adelante. Así se puede borrar o cambiar una sola clase, esa y
-- las siguientes, o toda la serie.

create table if not exists public.institution_class_series (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  class_type text,
  coach_id uuid references public.institution_coaches(id) on delete set null,
  room text,
  start_time text not null,
  duration_minutes int not null default 60,
  capacity int not null default 20,
  waitlist_enabled boolean not null default true,
  description text,
  weekdays int[] not null,              -- 1 = lunes … 7 = domingo
  start_date date not null,
  until date,                           -- null = indefinidamente
  generated_until date,                 -- hasta qué día ya se crearon las clases
  created_at timestamptz not null default now()
);

alter table public.institution_classes add column if not exists series_id uuid references public.institution_class_series(id) on delete set null;
create unique index if not exists institution_classes_series_day on public.institution_classes(series_id, class_date) where series_id is not null;

alter table public.institution_class_series enable row level security;
drop policy if exists "Gym manages class series" on public.institution_class_series;
create policy "Gym manages class series" on public.institution_class_series
  using (public.institution_has_full_access(institution_id)) with check (public.institution_has_full_access(institution_id));
drop policy if exists "Gym reads class series" on public.institution_class_series;
create policy "Gym reads class series" on public.institution_class_series for select
  using (public.institution_has_read_access(institution_id) or public.is_institution_trainer(institution_id));

-- Crea las clases que faltan de las series de un gimnasio: las de fecha fija hasta su último día, las indefinidas
-- hasta 8 semanas desde hoy. La llama el panel del gimnasio y también la app del socio (así nunca se cortan).
create or replace function public.extend_class_series(p_institution uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  s record;
  v_from date;
  v_to date;
  v_count int := 0;
  v_n int;
begin
  if not (public.institution_has_read_access(p_institution) or public.is_institution_member(p_institution) or public.is_institution_trainer(p_institution)) then
    return 0;
  end if;
  for s in select * from public.institution_class_series where institution_id = p_institution loop
    v_from := greatest(s.start_date, coalesce(s.generated_until + 1, s.start_date));
    v_to := coalesce(s.until, current_date + 56);
    if v_from > v_to then continue; end if;
    insert into public.institution_classes (institution_id, name, class_type, coach_id, room, class_date, start_time, duration_minutes, capacity, waitlist_enabled, description, series_id)
    select s.institution_id, s.name, s.class_type, s.coach_id, s.room, d::date, s.start_time, s.duration_minutes, s.capacity, s.waitlist_enabled, s.description, s.id
      from generate_series(v_from, v_to, interval '1 day') d
     where extract(isodow from d)::int = any(s.weekdays)
    on conflict (series_id, class_date) where series_id is not null do nothing;
    get diagnostics v_n = row_count;
    v_count := v_count + v_n;
    update public.institution_class_series set generated_until = v_to where id = s.id;
  end loop;
  return v_count;
end;
$$;
grant execute on function public.extend_class_series(uuid) to authenticated;

-- ───────────── Abonos del gimnasio y comprobantes de caja ─────────────
-- Los abonos (planes) que vende el gimnasio: "Plan 5 días", "Pase libre"… con su precio. Al cobrarle un abono a un
-- socio queda anotado en la caja y el socio queda con ese plan.

create table if not exists public.institution_plans (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  price numeric(12,2) not null default 0,
  days_per_week int,                -- null = libre
  duration_days int not null default 30,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.institution_plans enable row level security;
drop policy if exists "Gym manages plans" on public.institution_plans;
create policy "Gym manages plans" on public.institution_plans
  using (public.can_operate_cash(institution_id)) with check (public.can_operate_cash(institution_id));
drop policy if exists "Gym and members read plans" on public.institution_plans;
create policy "Gym and members read plans" on public.institution_plans for select
  using (public.institution_has_read_access(institution_id) or public.is_institution_member(institution_id));

-- Número de comprobante y abono vendido en cada movimiento de caja.
alter table public.institution_cash_movements add column if not exists receipt_no bigint generated by default as identity;
alter table public.institution_cash_movements add column if not exists plan_id uuid references public.institution_plans(id) on delete set null;

-- Recepción también puede anotarle el abono al socio cuando se lo cobra.
create or replace function public.assign_member_plan(p_member uuid, p_plan uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_plan public.institution_plans;
  v_inst uuid;
begin
  select * into v_plan from public.institution_plans where id = p_plan;
  select institution_id into v_inst from public.institution_members where id = p_member;
  if v_plan.id is null or v_inst is null or v_plan.institution_id <> v_inst then raise exception 'Abono o socio inválido'; end if;
  if not public.can_operate_cash(v_inst) then raise exception 'No podés operar la caja'; end if;
  update public.institution_members set plan = v_plan.name, plan_amount = round(v_plan.price * 100)::int where id = p_member;
end;
$$;
grant execute on function public.assign_member_plan(uuid, uuid) to authenticated;
