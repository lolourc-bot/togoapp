-- El atleta registra su propia sesión desde la app.
--  * Series (reps / kg / hecho / nota): antes solo el coach podía escribirlas, así que lo que cargaba el atleta
--    no se guardaba ("No se pudo guardar"). Ahora las guarda con save_my_session_sets y puede leerlas.
--  * Sesión de campo (correr, bici, nado…): carga lo que hizo realmente (distancia, tiempo, pulso, RPE, notas) y
--    la cierra con complete_my_field_session.

drop policy if exists "Athlete reads own session sets" on public.athlete_session_sets;
create policy "Athlete reads own session sets" on public.athlete_session_sets for select
  using (exists (
    select 1 from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id
     where s.id = athlete_session_sets.session_id and a.auth_user_id = auth.uid()
  ));

-- Reemplaza las series de un ejercicio de una sesión propia. p_sets: [{reps, weight, done, note}, …]
create or replace function public.save_my_session_sets(p_session_id uuid, p_item_id text, p_sets jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_coach uuid;
begin
  select s.coach_id into v_coach
    from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id
   where s.id = p_session_id and a.auth_user_id = auth.uid();
  if v_coach is null then raise exception 'No es tu sesión'; end if;
  if jsonb_typeof(coalesce(p_sets, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_sets, '[]'::jsonb)) > 50 then
    raise exception 'Series inválidas';
  end if;

  delete from public.athlete_session_sets where session_id = p_session_id and item_id = p_item_id;
  insert into public.athlete_session_sets (coach_id, session_id, item_id, set_index, reps, weight, done, note)
  select v_coach, p_session_id, p_item_id, (e.ord - 1)::int,
         left(coalesce(e.val->>'reps', ''), 20), left(coalesce(e.val->>'weight', ''), 20),
         coalesce((e.val->>'done')::boolean, false), left(coalesce(e.val->>'note', ''), 500)
    from jsonb_array_elements(coalesce(p_sets, '[]'::jsonb)) with ordinality as e(val, ord);
end;
$$;
grant execute on function public.save_my_session_sets(uuid, text, jsonb) to authenticated;

-- Cierra una sesión de campo propia con lo que hizo realmente.
create or replace function public.complete_my_field_session(
  p_session_id uuid, p_real_distance text, p_real_time text, p_hr_avg text, p_hr_max text, p_notes text, p_rpe integer
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id
     where s.id = p_session_id and a.auth_user_id = auth.uid() and s.field is not null
  ) then raise exception 'No es tu sesión'; end if;
  if p_rpe is not null and (p_rpe < 1 or p_rpe > 10) then raise exception 'RPE fuera de rango'; end if;

  update public.athlete_sessions
     set field = field || jsonb_strip_nulls(jsonb_build_object(
           'realDistance', nullif(left(trim(p_real_distance), 20), ''),
           'realTime', nullif(left(trim(p_real_time), 20), ''),
           'hrAvg', nullif(left(trim(p_hr_avg), 10), ''),
           'hrMax', nullif(left(trim(p_hr_max), 10), ''),
           'notes', nullif(left(trim(p_notes), 1000), '')))
   where id = p_session_id;

  perform public.complete_my_session(p_session_id, null);
  if p_rpe is not null then perform public.rate_my_session(p_session_id, p_rpe, null); end if;
end;
$$;
grant execute on function public.complete_my_field_session(uuid, text, text, text, text, text, integer) to authenticated;
