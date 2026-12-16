-- Athletes comment an exercise or a circuit of their session, optionally with photos or videos, and the coach sees
-- it in the session's results. Before this, both comment boxes only lived on the athlete's phone and never arrived.
--  * item_id: the exercise's item id, or 'circuit-<n>' for the session's n-th circuit (0-based).
--  * media: [{ "path": "<session_id>/<file>", "kind": "image" | "video" }] in the private `session-media` bucket.
--    Files are uploaded and opened only through signed URLs that the server hands out after checking the person
--    is that session's athlete (upload) or its athlete or coach (view): lib/session-media.ts.

create table if not exists public.athlete_item_comments (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null references public.athlete_sessions(id) on delete cascade,
  item_id text not null,
  body text not null default '',
  media jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique (session_id, item_id)
);
alter table public.athlete_item_comments enable row level security;

drop policy if exists "Coach reads athlete item comments" on public.athlete_item_comments;
create policy "Coach reads athlete item comments" on public.athlete_item_comments for select
  using (auth.uid() = coach_id);

drop policy if exists "Athlete reads own item comments" on public.athlete_item_comments;
create policy "Athlete reads own item comments" on public.athlete_item_comments for select
  using (exists (
    select 1 from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id
     where s.id = athlete_item_comments.session_id and a.auth_user_id = auth.uid()
  ));

-- Saves (or clears, when both are empty) the athlete's comment on one exercise or circuit of their own session.
create or replace function public.save_my_item_comment(p_session_id uuid, p_item_id text, p_body text, p_media jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_coach uuid;
  v_media jsonb := coalesce(p_media, '[]'::jsonb);
begin
  select s.coach_id into v_coach
    from public.athlete_sessions s join public.athletes a on a.id = s.athlete_id
   where s.id = p_session_id and a.auth_user_id = auth.uid();
  if v_coach is null then raise exception 'No es tu sesión'; end if;
  if coalesce(length(p_item_id), 0) = 0 or length(p_item_id) > 100 then raise exception 'Ítem inválido'; end if;
  if jsonb_typeof(v_media) <> 'array' or jsonb_array_length(v_media) > 6 then raise exception 'Adjuntos inválidos'; end if;
  if exists (
    select 1 from jsonb_array_elements(v_media) m
     where coalesce(m->>'path', '') not like p_session_id::text || '/%'
        or coalesce(m->>'kind', '') not in ('image', 'video')
  ) then raise exception 'Adjuntos inválidos'; end if;

  if coalesce(trim(p_body), '') = '' and jsonb_array_length(v_media) = 0 then
    delete from public.athlete_item_comments where session_id = p_session_id and item_id = p_item_id;
    return;
  end if;

  insert into public.athlete_item_comments (coach_id, session_id, item_id, body, media, updated_at)
  values (v_coach, p_session_id, p_item_id, left(coalesce(p_body, ''), 1000), v_media, now())
  on conflict (session_id, item_id)
  do update set body = excluded.body, media = excluded.media, updated_at = now();
end;
$$;
grant execute on function public.save_my_item_comment(uuid, text, text, jsonb) to authenticated;

-- Private bucket for those photos and videos (50 MB per file, the project's upload limit). Already created in
-- production through the Storage API on 2026-12-16; kept here so a new project gets it too.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('session-media', 'session-media', false, 52428800,
        array['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'])
on conflict (id) do nothing;
