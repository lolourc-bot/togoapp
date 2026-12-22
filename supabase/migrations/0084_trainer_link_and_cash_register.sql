-- 1. Entrenadores: si el mail que carga el gym/club ya tiene cuenta de TOGO, queda vinculado en el momento
--    ("Con cuenta"). Antes solo se vinculaba cuando esa persona volvía a iniciar sesión.
-- 2. Caja del gimnasio: abrir / cerrar caja, ventas, gastos y movimientos con medio de pago.

-- ───────────── 1. Entrenadores con cuenta ─────────────

create or replace function public.link_institution_coach_account()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
begin
  if new.auth_user_id is null and new.email is not null then
    select u.id into v_user from auth.users u where lower(u.email) = lower(new.email) limit 1;
    if v_user is not null and not exists (
      select 1 from public.institution_coaches c
       where c.institution_id = new.institution_id and c.auth_user_id = v_user and c.id <> new.id
    ) then
      new.auth_user_id := v_user;
      new.status := 'active';
      new.accepted_at := coalesce(new.accepted_at, now());
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists institution_coach_link_account on public.institution_coaches;
create trigger institution_coach_link_account
  before insert or update of email on public.institution_coaches
  for each row execute function public.link_institution_coach_account();

-- Los que ya estaban cargados con un mail que tiene cuenta.
update public.institution_coaches c
   set auth_user_id = u.id, status = 'active', accepted_at = coalesce(c.accepted_at, now())
  from auth.users u
 where c.auth_user_id is null and c.email is not null and lower(u.email) = lower(c.email)
   and not exists (select 1 from public.institution_coaches o where o.institution_id = c.institution_id and o.auth_user_id = u.id);

-- ───────────── 2. Caja ─────────────

-- Quién opera la caja: el dueño, el personal con acceso total y recepción.
create or replace function public.can_operate_cash(p_institution_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.institution_has_full_access(p_institution_id)
    or exists (
      select 1 from public.institution_staff s
       where s.institution_id = p_institution_id and s.auth_user_id = auth.uid()
         and s.status = 'active' and s.permission = 'reception'
    );
$$;
grant execute on function public.can_operate_cash(uuid) to authenticated;

create table if not exists public.institution_cash_registers (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  number int not null,
  opened_at timestamptz not null default now(),
  opened_by uuid references auth.users(id) on delete set null,
  opening_cash numeric(12,2) not null default 0,
  closed_at timestamptz,
  closed_by uuid references auth.users(id) on delete set null,
  counted_cash numeric(12,2),
  notes text,
  unique (institution_id, number)
);
-- Una sola caja abierta por gimnasio.
create unique index if not exists institution_cash_one_open on public.institution_cash_registers(institution_id) where closed_at is null;

create table if not exists public.institution_cash_movements (
  id uuid primary key default gen_random_uuid(),
  register_id uuid not null references public.institution_cash_registers(id) on delete cascade,
  institution_id uuid not null references public.institutions(id) on delete cascade,
  kind text not null check (kind in ('sale', 'expense', 'in', 'out')),
  method text not null default 'cash' check (method in ('cash', 'transfer', 'card')),
  amount numeric(12,2) not null check (amount > 0),
  description text not null default '',
  member_id uuid references public.institution_members(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists institution_cash_movements_register on public.institution_cash_movements(register_id, created_at);

alter table public.institution_cash_registers enable row level security;
alter table public.institution_cash_movements enable row level security;

drop policy if exists "Gym reads cash registers" on public.institution_cash_registers;
create policy "Gym reads cash registers" on public.institution_cash_registers for select
  using (public.can_operate_cash(institution_id));
drop policy if exists "Gym reads cash movements" on public.institution_cash_movements;
create policy "Gym reads cash movements" on public.institution_cash_movements for select
  using (public.can_operate_cash(institution_id));
-- Movimientos: se cargan y se borran solo mientras la caja está abierta. Abrir y cerrar va por las funciones de abajo.
drop policy if exists "Gym adds cash movements" on public.institution_cash_movements;
create policy "Gym adds cash movements" on public.institution_cash_movements for insert
  with check (public.can_operate_cash(institution_id)
    and exists (select 1 from public.institution_cash_registers r where r.id = register_id and r.institution_id = institution_cash_movements.institution_id and r.closed_at is null));
drop policy if exists "Gym removes cash movements" on public.institution_cash_movements;
create policy "Gym removes cash movements" on public.institution_cash_movements for delete
  using (public.can_operate_cash(institution_id)
    and exists (select 1 from public.institution_cash_registers r where r.id = register_id and r.closed_at is null));

create or replace function public.cash_open(p_institution uuid, p_opening numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_n int;
begin
  if not public.can_operate_cash(p_institution) then raise exception 'No podés operar la caja'; end if;
  if exists (select 1 from public.institution_cash_registers where institution_id = p_institution and closed_at is null) then
    raise exception 'Ya hay una caja abierta';
  end if;
  select coalesce(max(number), 0) + 1 into v_n from public.institution_cash_registers where institution_id = p_institution;
  insert into public.institution_cash_registers (institution_id, number, opened_by, opening_cash)
  values (p_institution, v_n, auth.uid(), greatest(coalesce(p_opening, 0), 0))
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.cash_open(uuid, numeric) to authenticated;

create or replace function public.cash_close(p_register uuid, p_counted numeric, p_notes text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_inst uuid;
begin
  select institution_id into v_inst from public.institution_cash_registers where id = p_register and closed_at is null;
  if v_inst is null then raise exception 'Esa caja ya está cerrada'; end if;
  if not public.can_operate_cash(v_inst) then raise exception 'No podés operar la caja'; end if;
  update public.institution_cash_registers
     set closed_at = now(), closed_by = auth.uid(), counted_cash = p_counted, notes = nullif(trim(coalesce(p_notes, '')), '')
   where id = p_register;
end;
$$;
grant execute on function public.cash_close(uuid, numeric, text) to authenticated;
