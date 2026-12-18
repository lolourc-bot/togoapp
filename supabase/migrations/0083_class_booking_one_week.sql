-- Las clases que se reservan una por una se pueden reservar recién una semana antes: una clase del jueves 18:00
-- se abre el jueves anterior a las 18:00. Cancelar sigue igual (hasta que empieza). El staff no tiene este límite.

create or replace function public.class_bookable_now(p_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.institution_classes c
     where c.id = p_class_id
       and ((c.class_date + c.start_time::time) at time zone 'America/Argentina/Buenos_Aires') > now()
       and ((c.class_date + c.start_time::time) at time zone 'America/Argentina/Buenos_Aires') <= now() + interval '7 days'
  );
$$;
grant execute on function public.class_bookable_now(uuid) to authenticated;

drop policy if exists "Member books own class" on public.institution_class_bookings;
create policy "Member books own class" on public.institution_class_bookings for insert
  with check (
    exists (select 1 from public.institution_members m where m.id = institution_class_bookings.member_id and m.auth_user_id = auth.uid())
    and public.class_bookable_now(institution_class_bookings.class_id)
  );
