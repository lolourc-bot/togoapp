-- Lesiones: si es quirúrgica o no (null = sin especificar).
alter table public.athlete_injuries add column if not exists surgical boolean;
