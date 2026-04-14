-- =============================================================================
-- Proyecto Supabase: PRINCIPAL (marketplace — www.gopocket.com.mx)
-- NO ejecutar en el proyecto "Live" (sesiones reales van en otro Supabase).
--
-- Consumido por Pocket-App:
--   POST /api/bridge/mirror/session       → upsert (onConflict: external_live_id)
--   POST /api/bridge/mirror/session-ended → update status por external_live_id
-- =============================================================================

create table if not exists public.live_session_mirrors (
  id uuid primary key default gen_random_uuid(),
  external_live_id uuid not null,
  host_id uuid not null,
  title text not null,
  cover_url text,
  status text not null,
  event_type text,
  mirror_token text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint live_session_mirrors_external_live_id_key unique (external_live_id)
);

create index if not exists live_session_mirrors_host_id_idx
  on public.live_session_mirrors (host_id);

create index if not exists live_session_mirrors_status_idx
  on public.live_session_mirrors (status);

comment on table public.live_session_mirrors is
  'Espejo de sesiones GoPocket Live; escribir solo desde API bridge (service role).';

-- Opcional: integridad con auth.users del mismo proyecto. Si falla (usuarios solo en otro proyecto), comenta este bloque.
alter table public.live_session_mirrors
  drop constraint if exists live_session_mirrors_host_id_fkey;

alter table public.live_session_mirrors
  add constraint live_session_mirrors_host_id_fkey
  foreign key (host_id) references auth.users (id) on delete cascade;

-- RLS: el cliente público no lee esta tabla; el servidor Next usa service_role (ignora RLS).
alter table public.live_session_mirrors enable row level security;
