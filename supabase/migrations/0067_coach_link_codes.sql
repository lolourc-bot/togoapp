-- Código del coach: cada coach tiene un código corto (ej. K7P2QX) que le pasa a sus atletas. Alguien que entró
-- a la app sin coach lo escribe en "Hoy" y queda como atleta de ese coach, ya vinculado a su cuenta.

create table if not exists public.coach_link_codes (
  coach_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  created_at timestamptz not null default now()
);
alter table public.coach_link_codes enable row level security;
drop policy if exists "Coach reads own code" on public.coach_link_codes;
create policy "Coach reads own code" on public.coach_link_codes for select using (coach_id = auth.uid());

-- Devuelve el código del coach logueado (lo crea la primera vez). Sin 0/O/1/I para que no se confundan.
create or replace function public.my_coach_link_code()
returns text language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select code into v_code from public.coach_link_codes where coach_id = auth.uid();
  if v_code is not null then return v_code; end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    begin
      insert into public.coach_link_codes (coach_id, code) values (auth.uid(), v_code);
      return v_code;
    exception when unique_violation then
      select code into v_code from public.coach_link_codes where coach_id = auth.uid();
      if v_code is not null then return v_code; end if;  -- otra pestaña lo creó al mismo tiempo
    end;
  end loop;
end;
$$;
grant execute on function public.my_coach_link_code() to authenticated;

-- El atleta escribe el código: queda como atleta activo de ese coach. Respeta el límite del plan gratis del coach
-- (3 atletas): si está lleno, avisa sin vincular. Devuelve el id de la ficha y el nombre del coach.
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
    select exists (select 1 from public.coach_subscriptions s where s.coach_id = v_coach and s.status = 'active') into v_paid;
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
