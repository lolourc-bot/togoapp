-- Accesos de institución: se reemplaza "Solo lectura" por "Recepción".
-- Recepción opera el día a día (socios, reservas de clases, asistencia), pero no toca la estructura
-- (clases, equipos, prácticas, entrenadores), la configuración, el plan ni el personal, y no borra socios.

update public.institution_staff set permission = 'reception' where permission = 'read_only';
alter table public.institution_staff drop constraint if exists institution_staff_permission_check;
alter table public.institution_staff add constraint institution_staff_permission_check
  check (permission in ('full_access', 'reception'));
alter table public.institution_staff alter column permission set default 'reception';

-- Dueño, acceso completo o recepción (staff activo).
create or replace function public.institution_can_operate(p_institution_id uuid)
returns boolean
language sql security definer set search_path = public stable as $$
  select public.institution_has_full_access(p_institution_id)
    or exists (
      select 1 from public.institution_staff s
      where s.institution_id = p_institution_id and s.auth_user_id = auth.uid()
        and s.status = 'active' and s.permission = 'reception'
    );
$$;
grant execute on function public.institution_can_operate(uuid) to authenticated;

-- Socios: recepción da de alta y edita (no borra).
drop policy if exists "Reception adds institution_members" on public.institution_members;
create policy "Reception adds institution_members" on public.institution_members for insert
  with check (public.institution_can_operate(institution_id));
drop policy if exists "Reception edits institution_members" on public.institution_members;
create policy "Reception edits institution_members" on public.institution_members for update
  using (public.institution_can_operate(institution_id)) with check (public.institution_can_operate(institution_id));

-- Reservas de clases: recepción anota, confirma, toma asistencia y cancela reservas.
drop policy if exists "Reception manages institution_class_bookings" on public.institution_class_bookings;
create policy "Reception manages institution_class_bookings" on public.institution_class_bookings
  using (exists (select 1 from public.institution_classes c where c.id = institution_class_bookings.class_id and public.institution_can_operate(c.institution_id)))
  with check (exists (select 1 from public.institution_classes c where c.id = institution_class_bookings.class_id and public.institution_can_operate(c.institution_id)));

-- Asistencia a prácticas (clubes).
drop policy if exists "Reception manages institution_practice_attendance" on public.institution_practice_attendance;
create policy "Reception manages institution_practice_attendance" on public.institution_practice_attendance
  using (exists (select 1 from public.institution_practices p where p.id = institution_practice_attendance.practice_id and public.institution_can_operate(p.institution_id)))
  with check (exists (select 1 from public.institution_practices p where p.id = institution_practice_attendance.practice_id and public.institution_can_operate(p.institution_id)));
