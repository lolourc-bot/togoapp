-- Aviso a los jugadores cuando el club cambia o cancela una práctica.
--  * Cambia el día, el horario o el lugar (o la pasan a otra categoría/división) → "Cambio en la práctica de <equipo>",
--    con cómo queda y cómo era antes.
--  * Se borra la práctica → "Práctica cancelada".
-- Le llega a cada jugador activo de esa categoría (y de esa división, si la práctica es de una sola). Si la pasaron a
-- otra categoría, le llega a los de las dos. Solo para prácticas de hoy en adelante, y no cuando se borra la categoría
-- entera. Lo genera la base de datos, así llega la cambie quien la cambie (dueño, entrenador o PF).

create or replace function public.practice_when_label(p_date date, p_start text, p_end text, p_place text)
returns text language sql immutable set search_path = public as $$
  select (array['dom','lun','mar','mié','jue','vie','sáb'])[extract(dow from p_date)::int + 1] || ' ' || to_char(p_date, 'DD/MM')
         || ' de ' || p_start || ' a ' || p_end
         || coalesce(' en ' || nullif(trim(p_place), ''), '');
$$;

-- Jugadores (fila de athletes) de una categoría/división del club.
create or replace function public.practice_players(p_team_id uuid, p_division_id uuid)
returns table (athlete_id uuid, coach_id uuid) language sql stable security definer set search_path = public as $$
  select a.id, a.coach_id
    from public.institution_members m
    join public.athletes a on a.institution_member_id = m.id
   where m.team_id = p_team_id and m.status = 'active'
     and (p_division_id is null or m.division_id = p_division_id);
$$;

create or replace function public.notify_practice_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_team text;
  v_title text;
  v_body text;
begin
  if tg_op = 'DELETE' then
    if old.practice_date < v_today then return old; end if;
    select name into v_team from public.institution_teams where id = old.team_id;
    if v_team is null then return old; end if; -- se borró la categoría entera
    v_title := 'Práctica cancelada · ' || v_team;
    v_body := 'Se canceló la práctica del ' || public.practice_when_label(old.practice_date, old.start_time, old.end_time, old.place) || '.';
    insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
    select distinct p.coach_id, p.athlete_id, 'athlete', 'practice', v_title, v_body
      from public.practice_players(old.team_id, old.division_id) p;
    return old;
  end if;

  -- UPDATE: solo si cambió algo que le importa al jugador.
  if new.practice_date is not distinct from old.practice_date
     and new.start_time is not distinct from old.start_time
     and new.end_time is not distinct from old.end_time
     and coalesce(trim(new.place), '') = coalesce(trim(old.place), '')
     and new.team_id is not distinct from old.team_id
     and new.division_id is not distinct from old.division_id then
    return new;
  end if;
  if new.practice_date < v_today and old.practice_date < v_today then return new; end if;

  select name into v_team from public.institution_teams where id = new.team_id;
  v_title := 'Cambio en la práctica · ' || coalesce(v_team, 'tu equipo');
  v_body := 'Ahora es el ' || public.practice_when_label(new.practice_date, new.start_time, new.end_time, new.place)
         || '. Antes: ' || public.practice_when_label(old.practice_date, old.start_time, old.end_time, old.place) || '.';

  insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
  select distinct p.coach_id, p.athlete_id, 'athlete', 'practice', v_title, v_body
    from (
      select * from public.practice_players(new.team_id, new.division_id)
      union
      select * from public.practice_players(old.team_id, old.division_id)
    ) p;
  return new;
end;
$$;

drop trigger if exists practice_change_notify on public.institution_practices;
create trigger practice_change_notify after update or delete on public.institution_practices
  for each row execute function public.notify_practice_change();
