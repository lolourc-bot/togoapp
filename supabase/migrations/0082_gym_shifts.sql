-- Fixed shifts ("turnos") for gyms where members always go at the same time, alongside bookable classes.
--  * institution_shifts: a repeating slot, e.g. Mon–Fri 17:00, 60 min, 15 places, with a coach.
--  * institution_shift_members: who is in each shift, either on fixed days (mode 'fixed', `days` ⊆ the shift's days)
--    or a number of times per week (mode 'weekly', `times_per_week`; they pick the days each week).
--  * institution_shift_events: per date, a member who won't come ('absent'), who comes to make up a missed class
--    ('makeup'), or a weekly member's chosen day ('booked').
--  * institution_shift_attendance: who actually came (marked by the gym).
-- Weekdays are 1 = Monday … 7 = Sunday.

create table if not exists public.institution_shifts (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  weekdays int[] not null,
  start_time text not null,
  duration_minutes int not null default 60 check (duration_minutes between 15 and 600),
  capacity int not null default 15 check (capacity between 1 and 500),
  coach_id uuid references public.institution_coaches(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists institution_shifts_inst_idx on public.institution_shifts (institution_id);

create table if not exists public.institution_shift_members (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.institution_shifts(id) on delete cascade,
  member_id uuid not null references public.institution_members(id) on delete cascade,
  mode text not null default 'fixed' check (mode in ('fixed', 'weekly')),
  days int[] not null default '{}',
  times_per_week int not null default 0 check (times_per_week between 0 and 7),
  created_at timestamptz not null default now(),
  unique (shift_id, member_id)
);
create index if not exists institution_shift_members_member_idx on public.institution_shift_members (member_id);

create table if not exists public.institution_shift_events (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.institution_shifts(id) on delete cascade,
  member_id uuid not null references public.institution_members(id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('absent', 'makeup', 'booked')),
  created_at timestamptz not null default now(),
  unique (shift_id, member_id, date, kind)
);
create index if not exists institution_shift_events_date_idx on public.institution_shift_events (shift_id, date);

create table if not exists public.institution_shift_attendance (
  shift_id uuid not null references public.institution_shifts(id) on delete cascade,
  member_id uuid not null references public.institution_members(id) on delete cascade,
  date date not null,
  present boolean not null default true,
  primary key (shift_id, member_id, date)
);

alter table public.institution_shifts enable row level security;
alter table public.institution_shift_members enable row level security;
alter table public.institution_shift_events enable row level security;
alter table public.institution_shift_attendance enable row level security;

-- The gym (owner and staff with full access) manages everything; read access (reception, trainers) sees it.
drop policy if exists "Gym manages shifts" on public.institution_shifts;
create policy "Gym manages shifts" on public.institution_shifts
  using (public.institution_has_full_access(institution_id)) with check (public.institution_has_full_access(institution_id));
drop policy if exists "Gym and members read shifts" on public.institution_shifts;
create policy "Gym and members read shifts" on public.institution_shifts for select
  using (public.institution_has_read_access(institution_id) or public.is_institution_member(institution_id) or public.is_institution_trainer(institution_id));

drop policy if exists "Gym manages shift members" on public.institution_shift_members;
create policy "Gym manages shift members" on public.institution_shift_members
  using (exists (select 1 from public.institution_shifts s where s.id = shift_id and public.institution_has_full_access(s.institution_id)))
  with check (exists (select 1 from public.institution_shifts s where s.id = shift_id and public.institution_has_full_access(s.institution_id)));
drop policy if exists "Gym and the member read shift members" on public.institution_shift_members;
create policy "Gym and the member read shift members" on public.institution_shift_members for select
  using (exists (select 1 from public.institution_shifts s where s.id = shift_id
                  and (public.institution_has_read_access(s.institution_id) or public.is_institution_trainer(s.institution_id)))
         or exists (select 1 from public.institution_members m where m.id = member_id and m.auth_user_id = auth.uid()));

drop policy if exists "Gym manages shift events" on public.institution_shift_events;
create policy "Gym manages shift events" on public.institution_shift_events
  using (exists (select 1 from public.institution_shifts s where s.id = shift_id and public.institution_has_full_access(s.institution_id)))
  with check (exists (select 1 from public.institution_shifts s where s.id = shift_id and public.institution_has_full_access(s.institution_id)));
drop policy if exists "Gym and the member read shift events" on public.institution_shift_events;
create policy "Gym and the member read shift events" on public.institution_shift_events for select
  using (exists (select 1 from public.institution_shifts s where s.id = shift_id
                  and (public.institution_has_read_access(s.institution_id) or public.is_institution_trainer(s.institution_id)))
         or exists (select 1 from public.institution_members m where m.id = member_id and m.auth_user_id = auth.uid()));

drop policy if exists "Gym takes shift attendance" on public.institution_shift_attendance;
create policy "Gym takes shift attendance" on public.institution_shift_attendance
  using (exists (select 1 from public.institution_shifts s where s.id = shift_id
                  and (public.institution_has_read_access(s.institution_id) or public.is_institution_trainer(s.institution_id))))
  with check (exists (select 1 from public.institution_shifts s where s.id = shift_id
                  and (public.institution_has_read_access(s.institution_id) or public.is_institution_trainer(s.institution_id))));
drop policy if exists "Member reads own shift attendance" on public.institution_shift_attendance;
create policy "Member reads own shift attendance" on public.institution_shift_attendance for select
  using (exists (select 1 from public.institution_members m where m.id = member_id and m.auth_user_id = auth.uid()));

-- How many people go to a shift on a date: fixed members whose days include it, minus those who said they won't
-- come, plus make-ups and weekly members who picked that day.
create or replace function public.shift_taken(p_shift uuid, p_date date)
returns int language sql stable security definer set search_path = public as $$
  select (
    (select count(*) from public.institution_shift_members sm
      where sm.shift_id = p_shift and sm.mode = 'fixed' and extract(isodow from p_date)::int = any(sm.days)
        and not exists (select 1 from public.institution_shift_events e
                         where e.shift_id = p_shift and e.member_id = sm.member_id and e.date = p_date and e.kind = 'absent'))
    + (select count(*) from public.institution_shift_events e
        where e.shift_id = p_shift and e.date = p_date and e.kind in ('makeup', 'booked'))
  )::int;
$$;

-- Occupancy of every shift of a gym between two dates (for the gym's day view and the member's app).
create or replace function public.shift_occupancy(p_institution uuid, p_from date, p_to date)
returns table (shift_id uuid, date date, taken int, capacity int)
language sql stable security definer set search_path = public as $$
  select s.id, d::date, public.shift_taken(s.id, d::date), s.capacity
    from public.institution_shifts s
    cross join generate_series(p_from, least(p_to, p_from + 62), interval '1 day') d
   where s.institution_id = p_institution and s.active
     and extract(isodow from d)::int = any(s.weekdays)
     and (public.institution_has_read_access(p_institution) or public.is_institution_member(p_institution)
          or public.is_institution_trainer(p_institution));
$$;
grant execute on function public.shift_occupancy(uuid, date, date) to authenticated;

-- The signed-in member's row in the shift's gym.
create or replace function public.my_member_for_shift(p_shift uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select m.id from public.institution_members m join public.institution_shifts s on s.institution_id = m.institution_id
   where s.id = p_shift and m.auth_user_id = auth.uid() and m.status = 'active' limit 1;
$$;

-- Member: "no voy" / "sí voy" on one of their fixed days.
create or replace function public.shift_set_absent(p_shift uuid, p_date date, p_absent boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.my_member_for_shift(p_shift);
begin
  if v_member is null then raise exception 'No sos socio de este gimnasio'; end if;
  if p_date < current_date then raise exception 'Esa fecha ya pasó'; end if;
  if not exists (select 1 from public.institution_shift_members sm where sm.shift_id = p_shift and sm.member_id = v_member
                  and sm.mode = 'fixed' and extract(isodow from p_date)::int = any(sm.days)) then
    raise exception 'Ese día no es de tu turno';
  end if;
  if p_absent then
    insert into public.institution_shift_events (shift_id, member_id, date, kind) values (p_shift, v_member, p_date, 'absent')
    on conflict do nothing;
  else
    if public.shift_taken(p_shift, p_date) >= (select capacity from public.institution_shifts where id = p_shift) then
      raise exception 'Tu lugar ya lo tomó otra persona para ese día';
    end if;
    delete from public.institution_shift_events where shift_id = p_shift and member_id = v_member and date = p_date and kind = 'absent';
  end if;
end;
$$;
grant execute on function public.shift_set_absent(uuid, date, boolean) to authenticated;

-- Classes a member can still make up: days they said they'd miss in the last 30 days, minus make-ups already used.
create or replace function public.my_makeup_credits(p_institution uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(0,
    (select count(*) from public.institution_shift_events e join public.institution_members m on m.id = e.member_id
      where m.auth_user_id = auth.uid() and m.institution_id = p_institution and e.kind = 'absent'
        and e.date between current_date - 30 and current_date + 30)
    - (select count(*) from public.institution_shift_events e join public.institution_members m on m.id = e.member_id
        where m.auth_user_id = auth.uid() and m.institution_id = p_institution and e.kind = 'makeup'
          and e.date between current_date - 30 and current_date + 30))::int;
$$;
grant execute on function public.my_makeup_credits(uuid) to authenticated;

-- Member books a day: a weekly member picking one of their days, or anyone making up a missed class (if there's room).
create or replace function public.shift_book(p_shift uuid, p_date date)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_member uuid := public.my_member_for_shift(p_shift);
  v_shift public.institution_shifts%rowtype;
  v_assign public.institution_shift_members%rowtype;
  v_kind text;
  v_week_used int;
begin
  if v_member is null then raise exception 'No sos socio de este gimnasio'; end if;
  select * into v_shift from public.institution_shifts where id = p_shift and active;
  if v_shift.id is null then raise exception 'Ese turno ya no existe'; end if;
  if p_date < current_date or p_date > current_date + 30 then raise exception 'Elegí un día de las próximas semanas'; end if;
  if not (extract(isodow from p_date)::int = any(v_shift.weekdays)) then raise exception 'Ese turno no se da ese día'; end if;
  if public.shift_taken(p_shift, p_date) >= v_shift.capacity then raise exception 'Ese turno está completo ese día'; end if;

  select * into v_assign from public.institution_shift_members where shift_id = p_shift and member_id = v_member;
  if v_assign.id is not null and v_assign.mode = 'fixed' and extract(isodow from p_date)::int = any(v_assign.days) then
    raise exception 'Ese día ya es parte de tu turno';
  end if;

  if v_assign.id is not null and v_assign.mode = 'weekly' then
    select count(*) into v_week_used from public.institution_shift_events e
     where e.member_id = v_member and e.kind = 'booked'
       and date_trunc('week', e.date) = date_trunc('week', p_date::timestamp);
    if v_week_used >= v_assign.times_per_week then
      -- Already used the week's days: this one counts as a make-up if they have one.
      if public.my_makeup_credits(v_shift.institution_id) <= 0 then raise exception 'Ya elegiste tus % días de esta semana', v_assign.times_per_week; end if;
      v_kind := 'makeup';
    else
      v_kind := 'booked';
    end if;
  else
    if public.my_makeup_credits(v_shift.institution_id) <= 0 then
      raise exception 'Para recuperar primero avisá que faltás a uno de tus días';
    end if;
    v_kind := 'makeup';
  end if;

  insert into public.institution_shift_events (shift_id, member_id, date, kind) values (p_shift, v_member, p_date, v_kind);
  return v_kind;
end;
$$;
grant execute on function public.shift_book(uuid, date) to authenticated;

-- Member cancels a booked day or a make-up.
create or replace function public.shift_unbook(p_shift uuid, p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare v_member uuid := public.my_member_for_shift(p_shift);
begin
  if v_member is null then raise exception 'No sos socio de este gimnasio'; end if;
  if p_date < current_date then raise exception 'Esa fecha ya pasó'; end if;
  delete from public.institution_shift_events
   where shift_id = p_shift and member_id = v_member and date = p_date and kind in ('booked', 'makeup');
end;
$$;
grant execute on function public.shift_unbook(uuid, date) to authenticated;
