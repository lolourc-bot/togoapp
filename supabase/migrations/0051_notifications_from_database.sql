-- Notificaciones que hasta ahora nunca llegaban.
--
-- La app intentaba crear desde el navegador los avisos para el coach ("Mensaje nuevo", "Atleta completó sesión",
-- "Mensaje en el equipo", "X subió un video nuevo"), pero quien los generaba no tenía permiso para escribir
-- notificaciones de otro usuario y el error quedaba escondido. Ahora los crea la base de datos al guardarse lo que
-- los dispara, y cada aviso va a la persona correcta:
--   * sesión completada → al coach que armó esa sesión (en una institución, el entrenador o PF que la creó);
--   * mensaje del atleta → al coach de ese chat;
--   * mensaje de un atleta en el chat del equipo → al coach del equipo (en el club, a todos los que están a cargo)
--     y al resto de los integrantes;
--   * video nuevo en la biblioteca → a los coaches que siguen a quien lo subió.

create or replace function public.notify_session_completed()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_coach uuid;
  v_athlete uuid;
  v_session text;
  v_name text;
begin
  select s.coach_id, s.athlete_id, coalesce(nullif(trim(s.name), ''), 'su sesión'), coalesce(a.full_name, 'Un atleta')
    into v_coach, v_athlete, v_session, v_name
    from public.athlete_sessions s left join public.athletes a on a.id = s.athlete_id
   where s.id = new.session_id;
  if v_coach is not null then
    insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
    values (v_coach, v_athlete, 'coach', 'done', 'Atleta completó sesión', v_name || ' completó ' || v_session || '.');
  end if;
  return new;
end;
$$;
drop trigger if exists session_completed_notify on public.session_completions;
create trigger session_completed_notify after insert on public.session_completions
  for each row execute function public.notify_session_completed();

create or replace function public.notify_athlete_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  if new.sender <> 'athlete' then return new; end if;
  select coalesce(full_name, 'Un atleta') into v_name from public.athletes where id = new.athlete_id;
  insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
  values (new.coach_id, new.athlete_id, 'coach', 'message', 'Mensaje nuevo', coalesce(v_name, 'Un atleta') || ': ' || left(new.body, 200));
  return new;
end;
$$;
drop trigger if exists athlete_message_notify on public.messages;
create trigger athlete_message_notify after insert on public.messages
  for each row execute function public.notify_athlete_message();

create or replace function public.notify_team_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_team record;
  v_sender text;
begin
  if new.sender_athlete_id is null then return new; end if;
  select t.id, t.name, t.coach_id, t.institution_team_id into v_team from public.teams t where t.id = new.team_id;
  if v_team.id is null then return new; end if;
  select coalesce(full_name, 'Un atleta') into v_sender from public.athletes where id = new.sender_athlete_id;
  if v_team.institution_team_id is null then
    insert into public.notifications (coach_id, audience, kind, title, body)
    values (v_team.coach_id, 'coach', 'teamMessage', 'Mensaje en ' || v_team.name, v_sender || ': ' || left(new.body, 200));
  else
    insert into public.notifications (coach_id, audience, kind, title, body)
    select distinct c.auth_user_id, 'coach', 'teamMessage', 'Mensaje en ' || v_team.name, v_sender || ': ' || left(new.body, 200)
      from public.institution_team_staff ts
      join public.institution_coaches c on c.id = ts.coach_id
     where ts.team_id = v_team.institution_team_id and c.status = 'active' and c.auth_user_id is not null;
  end if;
  -- Y al resto de los integrantes (el atleta que escribe no puede crear avisos para otros).
  insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
  select v_team.coach_id, tm.athlete_id, 'athlete', 'teamMessage', 'Mensaje en ' || v_team.name, v_sender || ': ' || left(new.body, 200)
    from public.team_members tm
   where tm.team_id = v_team.id and tm.athlete_id <> new.sender_athlete_id;
  return new;
end;
$$;
drop trigger if exists team_message_notify on public.team_messages;
create trigger team_message_notify after insert on public.team_messages
  for each row execute function public.notify_team_message();

create or replace function public.notify_new_coach_video()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  select coalesce(nullif(full_name, ''), 'Un coach que seguís') into v_name from public.profiles where id = new.coach_id;
  insert into public.notifications (coach_id, audience, kind, title, body)
  select f.follower_id, 'coach', 'newCoachVideo', coalesce(v_name, 'Un coach que seguís') || ' subió un video nuevo', new.name
    from public.coach_follows f
   where f.followed_id = new.coach_id;
  return new;
end;
$$;
drop trigger if exists coach_video_notify on public.coach_videos;
create trigger coach_video_notify after insert on public.coach_videos
  for each row execute function public.notify_new_coach_video();

-- El atleta ve los equipos en los que está (nombre, foto). En el proyecto original esta regla se creó fuera de las
-- migraciones; la dejamos escrita acá (si ya existe una parecida, esta solo se suma).
-- (Se resuelve con una función para no entrar en un círculo de reglas teams ↔ team_members.)
create or replace function public.athlete_in_team(p_team_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.team_members tm join public.athletes a on a.id = tm.athlete_id
                  where tm.team_id = p_team_id and a.auth_user_id = auth.uid());
$$;
grant execute on function public.athlete_in_team(uuid) to authenticated;
drop policy if exists "Athlete reads own teams" on public.teams;
create policy "Athlete reads own teams" on public.teams for select using (public.athlete_in_team(id));

-- Nombres de los coaches que pueden escribir en el chat de cada equipo (en el club hay varios), para mostrar quién
-- mandó cada mensaje. Solo para equipos que el usuario ve (como coach o como integrante).
create or replace function public.team_coach_names(p_team_ids uuid[])
returns table (user_id uuid, full_name text)
language sql security definer set search_path = public stable as $$
  select distinct t.coach_id, coalesce(nullif(p.full_name, ''), 'Coach')
    from public.teams t left join public.profiles p on p.id = t.coach_id
   where t.id = any(p_team_ids) and (public.can_manage_team(t.id) or public.athlete_in_team(t.id))
  union
  select distinct c.auth_user_id, c.full_name
    from public.teams t
    join public.institution_team_staff ts on ts.team_id = t.institution_team_id
    join public.institution_coaches c on c.id = ts.coach_id
   where t.id = any(p_team_ids) and c.auth_user_id is not null
     and (public.can_manage_team(t.id) or public.athlete_in_team(t.id));
$$;
grant execute on function public.team_coach_names(uuid[]) to authenticated;
