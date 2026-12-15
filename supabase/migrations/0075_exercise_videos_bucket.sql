-- Coaches' own exercise videos (paid plans only). Public so athletes can play them; one folder per coach.
-- No insert policy on purpose: uploads only happen through a one-time signed URL that the server hands out
-- after checking the coach is signed in and on a paid plan (lib/exercise-video-upload.ts).
-- 50 MB per file (the project's upload limit today) and only video types.
-- Already created in production through the Storage API on 2026-12-15; kept here so a new project gets it too.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-videos', 'exercise-videos', true, 52428800, array['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'])
on conflict (id) do nothing;
