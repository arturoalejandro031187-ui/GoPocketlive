-- Analítica web básica para panel administrador.
create table if not exists public.web_page_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event_type text not null default 'page_view',
  page_path text not null,
  page_url text null,
  referrer_url text null,
  source text null,
  social_network text null,
  is_guest boolean not null default true,
  user_id uuid null,
  session_id text null,
  visitor_hash text null,
  user_agent text null,
  country text null
);

create index if not exists web_page_events_created_at_idx
  on public.web_page_events (created_at desc);

create index if not exists web_page_events_page_path_idx
  on public.web_page_events (page_path);

create index if not exists web_page_events_source_idx
  on public.web_page_events (source, social_network);

create index if not exists web_page_events_guest_idx
  on public.web_page_events (is_guest, created_at desc);

create index if not exists web_page_events_session_idx
  on public.web_page_events (session_id);

create table if not exists public.web_post_views (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  post_id uuid not null references public.social_posts(id) on delete cascade,
  viewer_user_id uuid null,
  is_guest boolean not null default true,
  session_id text null,
  source text null,
  social_network text null,
  page_path text null,
  visitor_hash text null
);

create index if not exists web_post_views_created_at_idx
  on public.web_post_views (created_at desc);

create index if not exists web_post_views_post_id_idx
  on public.web_post_views (post_id, created_at desc);

create index if not exists web_post_views_guest_idx
  on public.web_post_views (is_guest, created_at desc);
