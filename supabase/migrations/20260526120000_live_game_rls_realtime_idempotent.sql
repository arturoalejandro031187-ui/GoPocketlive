-- Idempotente: seguro si ya corriste game_tables_migration.sql o parte de él.
-- Corrige 42710 (policy already exists) y asegura Realtime en tablas de juegos / rifa.

-- RLS (re-ejecutar no rompe)
alter table if exists public.live_loteria_status enable row level security;
alter table if exists public.live_loteria_players enable row level security;
alter table if exists public.live_bingo_status enable row level security;
alter table if exists public.live_bingo_players enable row level security;
alter table if exists public.live_rifa_tickets enable row level security;
alter table if exists public.live_setlist_voting enable row level security;

-- Políticas SELECT públicas (solo si faltan)
do $$
begin
  if to_regclass('public.live_loteria_status') is not null
     and not exists (
       select 1 from pg_policies
       where schemaname = 'public' and tablename = 'live_loteria_status'
         and policyname = 'Public Read Loteria Status'
     ) then
    execute $p$create policy "Public Read Loteria Status" on public.live_loteria_status for select using (true)$p$;
  end if;

  if to_regclass('public.live_loteria_players') is not null
     and not exists (
       select 1 from pg_policies
       where schemaname = 'public' and tablename = 'live_loteria_players'
         and policyname = 'Public Read Loteria Players'
     ) then
    execute $p$create policy "Public Read Loteria Players" on public.live_loteria_players for select using (true)$p$;
  end if;

  if to_regclass('public.live_bingo_status') is not null
     and not exists (
       select 1 from pg_policies
       where schemaname = 'public' and tablename = 'live_bingo_status'
         and policyname = 'Public Read Bingo Status'
     ) then
    execute $p$create policy "Public Read Bingo Status" on public.live_bingo_status for select using (true)$p$;
  end if;

  if to_regclass('public.live_bingo_players') is not null
     and not exists (
       select 1 from pg_policies
       where schemaname = 'public' and tablename = 'live_bingo_players'
         and policyname = 'Public Read Bingo Players'
     ) then
    execute $p$create policy "Public Read Bingo Players" on public.live_bingo_players for select using (true)$p$;
  end if;

  if to_regclass('public.live_rifa_tickets') is not null
     and not exists (
       select 1 from pg_policies
       where schemaname = 'public' and tablename = 'live_rifa_tickets'
         and policyname = 'Public Read Rifa Tickets'
     ) then
    execute $p$create policy "Public Read Rifa Tickets" on public.live_rifa_tickets for select using (true)$p$;
  end if;

  if to_regclass('public.live_setlist_voting') is not null
     and not exists (
       select 1 from pg_policies
       where schemaname = 'public' and tablename = 'live_setlist_voting'
         and policyname = 'Public Read Setlist'
     ) then
    execute $p$create policy "Public Read Setlist" on public.live_setlist_voting for select using (true)$p$;
  end if;
end $$;

-- Realtime: añadir tabla a la publicación solo si aún no está (evita duplicado)
do $$
begin
  if to_regclass('public.live_loteria_status') is not null
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_loteria_status'
     ) then
    alter publication supabase_realtime add table public.live_loteria_status;
  end if;

  if to_regclass('public.live_loteria_players') is not null
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_loteria_players'
     ) then
    alter publication supabase_realtime add table public.live_loteria_players;
  end if;

  if to_regclass('public.live_bingo_status') is not null
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_bingo_status'
     ) then
    alter publication supabase_realtime add table public.live_bingo_status;
  end if;

  if to_regclass('public.live_bingo_players') is not null
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_bingo_players'
     ) then
    alter publication supabase_realtime add table public.live_bingo_players;
  end if;

  if to_regclass('public.live_rifa_tickets') is not null
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_rifa_tickets'
     ) then
    alter publication supabase_realtime add table public.live_rifa_tickets;
  end if;

  if to_regclass('public.live_setlist_voting') is not null
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_setlist_voting'
     ) then
    alter publication supabase_realtime add table public.live_setlist_voting;
  end if;
end $$;
