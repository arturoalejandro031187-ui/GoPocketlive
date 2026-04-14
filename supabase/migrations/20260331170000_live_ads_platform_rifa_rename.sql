-- Proyecto Live: anuncios, videos plataforma, columna is_free_session, rename rifa
-- (aplicado en remoto; archivo para otros entornos / referencia)

do $$
begin
  if to_regclass('public.live_rifas_tickets') is not null
     and to_regclass('public.live_rifa_tickets') is null then
    alter table public.live_rifas_tickets rename to live_rifa_tickets;
  end if;
end $$;

alter table public.live_sessions add column if not exists is_free_session boolean not null default true;

create table if not exists public.live_ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'overlay',
  title text not null,
  subtitle text,
  content_url text,
  target_url text,
  cta_text text not null default 'Ver más',
  duration_secs int not null default 10,
  frequency_mins int not null default 5,
  advertiser_name text,
  priority int not null default 1,
  is_active boolean not null default true,
  impressions int not null default 0,
  clicks int not null default 0,
  start_date timestamptz,
  end_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_live_ad_campaigns_active on public.live_ad_campaigns (is_active, priority desc);

create table if not exists public.live_ad_impressions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.live_ad_campaigns(id) on delete cascade,
  session_id uuid references public.live_sessions(id) on delete set null,
  viewer_id uuid,
  type text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_live_ad_impressions_campaign on public.live_ad_impressions (campaign_id, created_at desc);

create table if not exists public.platform_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  video_url text not null,
  thumbnail_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_platform_videos_sort on public.platform_videos (is_active, sort_order);

alter table public.live_ad_campaigns enable row level security;
alter table public.live_ad_impressions enable row level security;
alter table public.platform_videos enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='live_ad_campaigns' and policyname='live_ad_campaigns_read_all') then
    create policy "live_ad_campaigns_read_all" on public.live_ad_campaigns for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='platform_videos' and policyname='platform_videos_read_all') then
    create policy "platform_videos_read_all" on public.platform_videos for select using (true);
  end if;
end $$;
