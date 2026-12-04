-- El jugador ve a sus compañeros de equipo. Antes las reglas solo le dejaban ver su propia fila de team_members, así
-- que en "Hoy" su equipo decía "1 integrantes" y en el chat del equipo los mensajes de los demás salían como "Atleta".
-- Solo devuelve nombres de equipos en los que el usuario está (o que maneja como coach).

create or replace function public.my_team_roster(p_team_ids uuid[])
returns table (team_id uuid, athlete_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select tm.team_id, tm.athlete_id, coalesce(nullif(trim(a.full_name), ''), 'Atleta')
    from public.team_members tm
    join public.athletes a on a.id = tm.athlete_id
   where tm.team_id = any(p_team_ids)
     and (public.athlete_in_team(tm.team_id) or public.can_manage_team(tm.team_id))
   order by a.full_name;
$$;
grant execute on function public.my_team_roster(uuid[]) to authenticated;
