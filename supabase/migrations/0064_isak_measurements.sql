-- Medición completa con protocolo ISAK (perfil restringido). Se guardan las tomas crudas de cada sitio (para poder
-- recalcular si cambia la ecuación o se corrige un dato) y el resultado calculado al guardar. Peso, talla, % grasa,
-- Σ6 pliegues y cintura también van a sus columnas de siempre, así el gráfico de evolución las sigue mostrando.
alter table public.athlete_measurements add column if not exists protocol text not null default 'rapida'
  check (protocol in ('rapida', 'isak'));
alter table public.athlete_measurements add column if not exists isak jsonb;
alter table public.athlete_measurements add column if not exists results jsonb;
