-- Reacciones y comentarios en campañas publicitarias del feed (no reutilizan social_posts por FK a auth.users en Live)

create table if not exists public.live_ad_reactions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.live_ad_campaigns (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null default '❤️',
  created_at timestamptz not null default now(),
  unique (campaign_id, user_id)
);

create index if not exists live_ad_reactions_campaign_id_idx on public.live_ad_reactions (campaign_id);
create index if not exists live_ad_reactions_user_id_idx on public.live_ad_reactions (user_id);

create table if not exists public.live_ad_campaign_comments (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.live_ad_campaigns (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists live_ad_campaign_comments_campaign_id_idx on public.live_ad_campaign_comments (campaign_id, created_at);

alter table public.live_ad_reactions enable row level security;
alter table public.live_ad_campaign_comments enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'live_ad_reactions' and policyname = 'live_ad_reactions_read_all'
  ) then
    create policy "live_ad_reactions_read_all" on public.live_ad_reactions for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'live_ad_campaign_comments' and policyname = 'live_ad_campaign_comments_read_all'
  ) then
    create policy "live_ad_campaign_comments_read_all" on public.live_ad_campaign_comments for select using (true);
  end if;
end $$;
