-- 1) Shared private library: coaches linked here see and edit each other's own exercises (coach_videos) and saved
--    blocks (circuit_templates), as if it were one library. Adolfo and Pablo share theirs.
-- 2) Review of TOGO's public library: who checked each exercise's classification and when (admin "Revisar" tab).

create table if not exists public.library_partners (
  coach_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (coach_id, partner_id),
  check (coach_id <> partner_id)
);
alter table public.library_partners enable row level security;
drop policy if exists "Coach reads own library partners" on public.library_partners;
create policy "Coach reads own library partners" on public.library_partners for select using (auth.uid() = coach_id);

-- The coach plus everyone sharing a library with them.
create or replace function public.my_library_coaches()
returns setof uuid language sql stable security definer set search_path = public as $$
  select auth.uid() where auth.uid() is not null
  union
  select partner_id from public.library_partners where coach_id = auth.uid();
$$;
grant execute on function public.my_library_coaches() to authenticated;

drop policy if exists "Coach updates own videos" on public.coach_videos;
create policy "Coach updates own videos" on public.coach_videos
  for update using (coach_id in (select public.my_library_coaches()));
drop policy if exists "Coach deletes own videos" on public.coach_videos;
create policy "Coach deletes own videos" on public.coach_videos
  for delete using (coach_id in (select public.my_library_coaches()));

drop policy if exists "Coach manages circuit_templates" on public.circuit_templates;
create policy "Coach manages circuit_templates" on public.circuit_templates
  using (coach_id in (select public.my_library_coaches()))
  with check (coach_id in (select public.my_library_coaches()));

-- Adolfo and Pablo, both ways.
insert into public.library_partners (coach_id, partner_id)
select a.id, b.id
  from auth.users a, auth.users b
 where lower(a.email) in ('lolourc@gmail.com', 'pabloush0@gmail.com')
   and lower(b.email) in ('lolourc@gmail.com', 'pabloush0@gmail.com')
   and a.id <> b.id
on conflict do nothing;

alter table public.togo_videos add column if not exists reviewed_at timestamptz;
alter table public.togo_videos add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

-- Saved Lab sessions are part of the shared library too.
drop policy if exists "Coach manages session_templates" on public.session_templates;
create policy "Coach manages session_templates" on public.session_templates
  using (coach_id in (select public.my_library_coaches()))
  with check (coach_id in (select public.my_library_coaches()));
