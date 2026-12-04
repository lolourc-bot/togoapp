-- El socio solo puede reservar (o cancelar) una clase antes de que empiece. Antes podía reservar a las 11 una clase
-- de hoy a las 7. El staff (dueño, recepción, entrenador) sigue pudiendo anotar o sacar socios después, por ejemplo
-- para pasar asistencia: eso va por sus propias reglas, no por estas.

create or replace function public.class_not_started(p_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.institution_classes c
     where c.id = p_class_id
       and ((c.class_date + c.start_time::time) at time zone 'America/Argentina/Buenos_Aires') > now()
  );
$$;
grant execute on function public.class_not_started(uuid) to authenticated;

drop policy if exists "Member books own class" on public.institution_class_bookings;
create policy "Member books own class" on public.institution_class_bookings for insert
  with check (
    exists (select 1 from public.institution_members m where m.id = institution_class_bookings.member_id and m.auth_user_id = auth.uid())
    and public.class_not_started(institution_class_bookings.class_id)
  );

drop policy if exists "Member cancels own booking" on public.institution_class_bookings;
create policy "Member cancels own booking" on public.institution_class_bookings for delete
  using (
    exists (select 1 from public.institution_members m where m.id = institution_class_bookings.member_id and m.auth_user_id = auth.uid())
    and public.class_not_started(institution_class_bookings.class_id)
  );
