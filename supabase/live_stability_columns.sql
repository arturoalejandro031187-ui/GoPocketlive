-- Migración para estabilidad de sesiones "The Architect"
-- Permite rastrear la presencia del host sin cerrar el live inmediatamente en pagehide

alter table public.live_sessions
add column if not exists host_presence text,
add column if not exists host_last_seen timestamptz,
add column if not exists host_offline_candidate boolean default false,
add column if not exists ended_by text;

comment on column public.live_sessions.host_presence is 'Estado del host: foreground, background, offline';
comment on column public.live_sessions.host_offline_candidate is 'Marcado cuando el beacon de pagehide se activa, pero antes del TTL real';
comment on column public.live_sessions.ended_by is 'Quién terminó la sesión: host, admin, system';
