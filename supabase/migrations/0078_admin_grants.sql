-- TOGO admins (profiles.is_admin) can give a coach free access (forever or until a date) or a discount on their
-- subscription, from the /admin panel. Admins themselves always have unlimited access.
--  * coach_grants: one row per coach with what was granted. Only the server (service role) writes it.
--  * coach_is_paid(coach): the single answer to "does this coach have a paid plan?" (active subscription, admin, or
--    free access in force). Used by the athlete limit of the free plan, in the database and in the apps.

create table if not exists public.coach_grants (
  coach_id uuid primary key references public.profiles(id) on delete cascade,
  free_forever boolean not null default false,
  free_until date,
  discount_percent int not null default 0 check (discount_percent between 0 and 100),
  discount_until date,
  note text,
  granted_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.coach_grants enable row level security;
drop policy if exists "Coach reads own grant" on public.coach_grants;
create policy "Coach reads own grant" on public.coach_grants for select using (auth.uid() = coach_id);

create or replace function public.coach_is_paid(p_coach uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.coach_subscriptions s where s.coach_id = p_coach and s.status = 'active')
      or exists (select 1 from public.profiles p where p.id = p_coach and p.is_admin)
      or exists (select 1 from public.coach_grants g where g.coach_id = p_coach
                  and (g.free_forever or (g.free_until is not null and g.free_until >= current_date)));
$$;
grant execute on function public.coach_is_paid(uuid) to anon, authenticated;

-- Pablo Ferreyra is a TOGO admin too (Adolfo already was).
update public.profiles set is_admin = true
 where id in (select id from auth.users where lower(email) in ('lolourc@gmail.com', 'pabloush0@gmail.com'));

-- The athlete code respects free access and admins too (same function as 0067 otherwise).
create or replace function public.link_with_coach_code(p_code text)
returns table (athlete_id uuid, coach_id uuid, coach_name text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_coach uuid;
  v_athlete uuid;
  v_email text;
  v_name text;
  v_paid boolean;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select c.coach_id into v_coach from public.coach_link_codes c where c.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if v_coach is null then raise exception 'invalid_code'; end if;
  if v_coach = auth.uid() then raise exception 'own_code'; end if;

  select a.id into v_athlete from public.athletes a where a.coach_id = v_coach and a.auth_user_id = auth.uid() limit 1;
  if v_athlete is null then
    v_paid := public.coach_is_paid(v_coach);
    if not v_paid and public.coach_athlete_count(v_coach) >= 3 then raise exception 'coach_full'; end if;

    select u.email, coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1))
      into v_email, v_name from auth.users u where u.id = auth.uid();
    insert into public.athletes (coach_id, full_name, email, auth_user_id, level)
    values (v_coach, v_name, v_email, auth.uid(), 'intermedio')
    returning id into v_athlete;

    -- Si ya le había escrito desde el marketplace, esa conversación sigue en el chat de siempre.
    alter table public.messages disable trigger athlete_message_notify;
    insert into public.messages (coach_id, athlete_id, sender, body, created_at, read_at)
    select v_coach, v_athlete, case when m.sender = 'coach' then 'coach' else 'athlete' end, m.body, m.created_at, coalesce(m.read_at, now())
      from public.coach_inquiry_messages m join public.coach_inquiries i on i.id = m.inquiry_id
     where i.coach_id = v_coach and i.user_id = auth.uid() and i.athlete_id is null
     order by m.created_at;
    alter table public.messages enable trigger athlete_message_notify;
    update public.coach_inquiries set athlete_id = v_athlete where coach_inquiries.coach_id = v_coach and user_id = auth.uid() and coach_inquiries.athlete_id is null;

    insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
    values (v_coach, v_athlete, 'coach', 'coach', 'Atleta nuevo', v_name || ' se sumó con tu código.');
  end if;

  return query select v_athlete, v_coach, coalesce((select p.full_name from public.profiles p where p.id = v_coach), 'Tu coach');
end;
$$;
grant execute on function public.link_with_coach_code(text) to authenticated;
