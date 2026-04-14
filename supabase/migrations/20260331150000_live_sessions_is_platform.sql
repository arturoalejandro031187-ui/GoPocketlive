-- Panel "plataforma live" y filtros de listados
alter table public.live_sessions add column if not exists is_platform boolean not null default false;

create index if not exists idx_live_sessions_is_platform_live
  on public.live_sessions (is_platform, status)
  where is_platform = true;

comment on column public.live_sessions.is_platform is 'Sesión oficial de plataforma (landing / OBS)';
