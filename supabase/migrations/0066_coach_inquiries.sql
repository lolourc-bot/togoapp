-- Consultas del marketplace: alguien que todavía no es atleta del coach le escribe desde su perfil público.
-- Es un chat aparte del de atletas (messages exige una ficha de atleta). El coach responde desde Mensajes y, si
-- acuerdan, lo suma como atleta: se crea la ficha ya vinculada a la cuenta y la conversación pasa al chat de siempre.

create table if not exists public.coach_inquiries (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  athlete_id uuid references public.athletes(id) on delete set null,  -- cuando el coach lo suma como atleta
  created_at timestamptz not null default now(),
  unique (coach_id, user_id)
);

create table if not exists public.coach_inquiry_messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.coach_inquiries(id) on delete cascade,
  sender text not null check (sender in ('coach', 'explorer')),
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists coach_inquiry_messages_inquiry_idx on public.coach_inquiry_messages (inquiry_id, created_at);

alter table public.coach_inquiries enable row level security;
alter table public.coach_inquiry_messages enable row level security;

drop policy if exists "Participants read inquiries" on public.coach_inquiries;
create policy "Participants read inquiries" on public.coach_inquiries for select
  using (user_id = auth.uid() or coach_id = auth.uid());

drop policy if exists "Participants read inquiry messages" on public.coach_inquiry_messages;
create policy "Participants read inquiry messages" on public.coach_inquiry_messages for select
  using (exists (select 1 from public.coach_inquiries i where i.id = inquiry_id and (i.user_id = auth.uid() or i.coach_id = auth.uid())));

drop policy if exists "Participants write inquiry messages" on public.coach_inquiry_messages;
create policy "Participants write inquiry messages" on public.coach_inquiry_messages for insert
  with check (exists (
    select 1 from public.coach_inquiries i
     where i.id = inquiry_id and i.athlete_id is null
       and ((sender = 'explorer' and i.user_id = auth.uid()) or (sender = 'coach' and i.coach_id = auth.uid()))
  ));

-- Abre (o reutiliza) la consulta con un coach y manda el primer mensaje. Nombre y mail salen de la cuenta.
create or replace function public.start_coach_inquiry(p_coach_id uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_email text;
  v_name text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_coach_id = auth.uid() then raise exception 'cannot contact yourself'; end if;
  if coalesce(trim(p_body), '') = '' then raise exception 'message required'; end if;
  if not exists (select 1 from public.profiles where id = p_coach_id) then raise exception 'coach not found'; end if;
  select email, coalesce(nullif(trim(raw_user_meta_data->>'full_name'), ''), split_part(email, '@', 1))
    into v_email, v_name from auth.users where id = auth.uid();
  insert into public.coach_inquiries (coach_id, user_id, full_name, email)
  values (p_coach_id, auth.uid(), v_name, v_email)
  on conflict (coach_id, user_id) do update set full_name = excluded.full_name, email = excluded.email
  returning id into v_id;
  insert into public.coach_inquiry_messages (inquiry_id, sender, body) values (v_id, 'explorer', trim(p_body));
  return v_id;
end;
$$;
grant execute on function public.start_coach_inquiry(uuid, text) to authenticated;

-- Marca como leídos los mensajes del otro lado.
create or replace function public.mark_inquiry_read(p_inquiry_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_side text;
begin
  select case when i.coach_id = auth.uid() then 'coach' when i.user_id = auth.uid() then 'explorer' end
    into v_side from public.coach_inquiries i where i.id = p_inquiry_id;
  if v_side is null then return; end if;
  update public.coach_inquiry_messages set read_at = now()
   where inquiry_id = p_inquiry_id and read_at is null and sender <> v_side;
end;
$$;
grant execute on function public.mark_inquiry_read(uuid) to authenticated;

-- El coach suma a la persona como atleta: ficha vinculada a su cuenta y la conversación pasa al chat de atletas.
create or replace function public.accept_coach_inquiry(p_inquiry_id uuid, p_level text default 'intermedio')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_inq public.coach_inquiries;
  v_athlete uuid;
begin
  select * into v_inq from public.coach_inquiries where id = p_inquiry_id and coach_id = auth.uid();
  if v_inq.id is null then raise exception 'inquiry not found'; end if;
  if v_inq.athlete_id is not null then return v_inq.athlete_id; end if;

  select id into v_athlete from public.athletes where coach_id = v_inq.coach_id and auth_user_id = v_inq.user_id limit 1;
  if v_athlete is null then
    insert into public.athletes (coach_id, full_name, email, auth_user_id, level)
    values (v_inq.coach_id, v_inq.full_name, v_inq.email, v_inq.user_id, coalesce(nullif(p_level, ''), 'intermedio'))
    returning id into v_athlete;
  end if;

  -- El historial sigue en el chat de siempre (sin disparar avisos de "mensaje nuevo" por cada uno).
  alter table public.messages disable trigger athlete_message_notify;
  insert into public.messages (coach_id, athlete_id, sender, body, created_at, read_at)
  select v_inq.coach_id, v_athlete, case when m.sender = 'coach' then 'coach' else 'athlete' end, m.body, m.created_at, coalesce(m.read_at, now())
    from public.coach_inquiry_messages m where m.inquiry_id = v_inq.id order by m.created_at;
  alter table public.messages enable trigger athlete_message_notify;

  update public.coach_inquiries set athlete_id = v_athlete where id = v_inq.id;
  return v_athlete;
end;
$$;
grant execute on function public.accept_coach_inquiry(uuid, text) to authenticated;

-- Aviso al coach cuando le llega una consulta.
create or replace function public.notify_coach_inquiry()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_inq public.coach_inquiries;
begin
  if new.sender <> 'explorer' then return new; end if;
  select * into v_inq from public.coach_inquiries where id = new.inquiry_id;
  insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
  values (v_inq.coach_id, null, 'coach', 'message', 'Consulta nueva', v_inq.full_name || ': ' || left(new.body, 200));
  return new;
end;
$$;
drop trigger if exists coach_inquiry_notify on public.coach_inquiry_messages;
create trigger coach_inquiry_notify after insert on public.coach_inquiry_messages
  for each row execute function public.notify_coach_inquiry();
