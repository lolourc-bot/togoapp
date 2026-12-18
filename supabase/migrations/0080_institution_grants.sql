-- TOGO admins can give a club or gym free access (forever or until a date) or a discount on its subscription,
-- from /admin → Cuentas, like coaches (0078). institution_is_paid() is what lets an institution add members and
-- coaches: an active subscription, free access in force, or an owner who is a TOGO admin.

create table if not exists public.institution_grants (
  institution_id uuid primary key references public.institutions(id) on delete cascade,
  free_forever boolean not null default false,
  free_until date,
  discount_percent int not null default 0 check (discount_percent between 0 and 100),
  discount_until date,
  note text,
  granted_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.institution_grants enable row level security;
drop policy if exists "Institution reads own grant" on public.institution_grants;
create policy "Institution reads own grant" on public.institution_grants for select
  using (exists (select 1 from public.institutions i where i.id = institution_grants.institution_id and i.owner_id = auth.uid())
         or exists (select 1 from public.institution_staff s where s.institution_id = institution_grants.institution_id
                     and s.auth_user_id = auth.uid() and s.status = 'active'));

create or replace function public.institution_is_paid(p_institution uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.institution_subscriptions s where s.institution_id = p_institution and s.status = 'active')
      or exists (select 1 from public.institution_grants g where g.institution_id = p_institution
                  and (g.free_forever or (g.free_until is not null and g.free_until >= current_date)))
      or exists (select 1 from public.institutions i join public.profiles p on p.id = i.owner_id
                  where i.id = p_institution and p.is_admin);
$$;
grant execute on function public.institution_is_paid(uuid) to authenticated;

-- Anyone can change their own name from the app (Perfil / Configuración). It's copied everywhere it shows:
-- their profile, their account, and the rows coaches, clubs and gyms see (athlete, member, coach, staff).
create or replace function public.set_my_name(p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare v text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80);
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if length(v) < 2 then raise exception 'Nombre inválido'; end if;
  update public.profiles set full_name = v where id = auth.uid();
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('full_name', v) where id = auth.uid();
  update public.athletes set full_name = v where auth_user_id = auth.uid();
  update public.institution_members set full_name = v where auth_user_id = auth.uid();
  update public.institution_coaches set full_name = v where auth_user_id = auth.uid();
  update public.institution_staff set full_name = v where auth_user_id = auth.uid();
end;
$$;
grant execute on function public.set_my_name(text) to authenticated;

-- Coach exercises: when saving one, the coach chooses "solo para mí" (them and their shared library) or "compartir
-- con la comunidad" (every coach sees it in Seguidos/Descubrir). Existing ones stay shared, as they were.
alter table public.coach_videos add column if not exists visibility text not null default 'community'
  check (visibility in ('private', 'community'));
drop policy if exists "Any coach reads coach videos" on public.coach_videos;
create policy "Any coach reads coach videos" on public.coach_videos
  for select using (
    auth.uid() is not null
    and (visibility = 'community' or coach_id in (select public.my_library_coaches()))
  );
-- Followers only hear about exercises shared with the community.
drop trigger if exists coach_video_notify on public.coach_videos;
create trigger coach_video_notify after insert on public.coach_videos
  for each row when (new.visibility = 'community') execute function public.notify_new_coach_video();
