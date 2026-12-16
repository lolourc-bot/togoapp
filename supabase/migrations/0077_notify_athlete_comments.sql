-- The coach gets a notice (in TOGO and as a push on the phone) when an athlete comments on an exercise or circuit
-- of a session, and again each time they attach a new photo or video. Editing the text of an existing comment
-- doesn't send another notice, so typing doesn't flood the coach.

create or replace function public.notify_athlete_item_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_athlete uuid;
  v_session text;
  v_name text;
  v_new_media int := jsonb_array_length(coalesce(new.media, '[]'::jsonb));
  v_old_media int := case when tg_op = 'UPDATE' then jsonb_array_length(coalesce(old.media, '[]'::jsonb)) else 0 end;
  v_title text;
begin
  if tg_op = 'UPDATE' and v_new_media <= v_old_media then return new; end if;

  select s.athlete_id, coalesce(nullif(trim(s.name), ''), 'su sesión'), coalesce(a.full_name, 'Un atleta')
    into v_athlete, v_session, v_name
    from public.athlete_sessions s left join public.athletes a on a.id = s.athlete_id
   where s.id = new.session_id;

  if v_new_media > v_old_media then
    v_title := case
      when exists (select 1 from jsonb_array_elements(new.media) with ordinality m(val, ord)
                    where m.ord > v_old_media and m.val->>'kind' = 'video')
        then v_name || ' te mandó un video'
      else v_name || ' te mandó una foto'
    end;
  else
    v_title := v_name || ' dejó un comentario';
  end if;

  insert into public.notifications (coach_id, athlete_id, audience, kind, title, body)
  values (new.coach_id, v_athlete, 'coach', 'athleteComment', v_title,
          'En ' || v_session || coalesce(': "' || nullif(left(trim(new.body), 140), '') || '"', '.'));
  return new;
end;
$$;

drop trigger if exists athlete_item_comment_notify on public.athlete_item_comments;
create trigger athlete_item_comment_notify after insert or update on public.athlete_item_comments
  for each row execute function public.notify_athlete_item_comment();
