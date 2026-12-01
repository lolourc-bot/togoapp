-- Consentimiento del atleta de un club/gimnasio: antes de usar la app acepta, de forma expresa, quién de la
-- institución ve qué datos suyos (incluidos datos de salud: lesiones, nutrición, bienestar, carga). Se guarda cuándo,
-- qué versión del texto aceptó y si declaró ser mayor de edad o tener autorización de madre/padre/tutor.
alter table public.institution_members add column if not exists data_consent_at timestamptz;
alter table public.institution_members add column if not exists data_consent_version text;
alter table public.institution_members add column if not exists data_consent_guardian boolean;

create or replace function public.accept_institution_data_consent(p_version text, p_guardian boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_version), '') = '' then raise exception 'version required'; end if;
  update public.institution_members
     set data_consent_at = now(), data_consent_version = p_version, data_consent_guardian = p_guardian
   where auth_user_id = auth.uid();
end;
$$;
grant execute on function public.accept_institution_data_consent(text, boolean) to authenticated;
