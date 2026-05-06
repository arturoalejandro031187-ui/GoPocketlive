-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live: Master Schema ( standalone project )
-- ═══════════════════════════════════════════════════════════════════════════════
-- Versión: 2.0 (The Architect)
-- Descripción: Consolidación de tablas, índices, RLS y lógica de negocio.
-- NOTA: Este script es idempotente y está diseñado para el SQL Editor de Supabase.

-- ─────────────────────────────────────────────────────────────────────────────
-- 0. Extensiones y Configuración Global
-- ─────────────────────────────────────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Tablas Core
-- ─────────────────────────────────────────────────────────────────────────────

-- Profiles: Sincronizado con Auth
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  first_name text,
  last_name text,
  phone text,
  nickname text,
  username text unique,
  avatar_url text,
  bio text,
  store_name text,
  bank_name text,
  clabe text,
  bank_holder_name text,
  rfc text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Live Sessions: La base del streaming
create table if not exists public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id),
  title text not null,
  description text,
  cover_url text,
  status text not null default 'draft' check (status in ('draft', 'live', 'ended', 'scheduled')),
  access_type text not null default 'public' check (access_type in (
    'public', 'private', 'access_code', -- access_code = legacy; la app usa también 'code', 'approval', 'invitation'
    'code', 'approval', 'invitation'
  )),
  access_code text,
  is_private boolean not null default false,
  active_camera_identity text,
  studio_logo_url text,
  -- Beneficencia / Metas
  beneficencia_cause_text text,
  beneficencia_goal_mxn numeric(14, 2),
  beneficencia_show_goal_bar boolean not null default true,
  -- Estabilidad (The Architect)
  host_presence text default 'offline',
  host_last_seen timestamptz,
  host_offline_candidate boolean default false,
  ended_by text,
  -- LiveKit specific
  livekit_room_name text,
  egress_hls_url text,
  viewer_count int default 0,
  is_platform boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  scheduled_at timestamptz,
  ended_at timestamptz
);

-- Acceso a sala (código, aprobación, mano alzada / voz): una fila por (sesión, usuario)
create table if not exists public.live_access (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending',
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique(session_id, user_id)
);

create index if not exists idx_live_access_session on public.live_access(session_id);

-- Wallets: Gestión de saldo unificada
create table if not exists public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance int not null default 0, -- Saldo total histórico / contable
  available_balance int not null default 0, -- Saldo usable (antes pocket_cash)
  held_balance int not null default 0, -- Saldo retenido (payouts en curso)
  currency text not null default 'MXN',
  updated_at timestamptz not null default now()
);

-- Wallet Transactions: Libro contable (Ledger)
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  amount int not null,
  type text not null, -- 'gift_sent', 'gift_received', 'topup', 'subscription', 'withdrawal', etc.
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Monetización y Regalos
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.gift_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  emoji text not null default '🎁',
  price_coins int not null check (price_coins > 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  rarity text,
  animation_key text,
  created_at timestamptz not null default now()
);

create table if not exists public.live_gift_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  streamer_id uuid not null references public.profiles(id),
  gift_id uuid not null references public.gift_catalog(id),
  coins int not null check (coins > 0),
  tx_purchase_id uuid,
  status text not null default 'ok' check (status in ('ok', 'failed', 'refunded')),
  created_at timestamptz not null default now()
);

create table if not exists public.coin_packages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  coins int not null check (coins > 0),
  price_mxn_cents int not null check (price_mxn_cents > 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.wallet_topups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  package_id uuid not null references public.coin_packages(id),
  amount_mxn_cents int not null,
  coins_granted int not null,
  provider text not null default 'conekta',
  provider_ref text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Suscripciones y Revenue
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.profiles(id),
  title text not null,
  price_coins int not null check (price_coins > 0),
  perks jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.profiles(id),
  user_id uuid not null references public.profiles(id),
  plan_id uuid not null references public.subscription_plans(id),
  status text not null default 'active',
  started_at timestamptz not null default now(),
  renew_at timestamptz,
  unique(streamer_id, user_id)
);

create table if not exists public.streamer_revenue_settings (
  streamer_id uuid primary key references public.profiles(id),
  platform_fee_bps int not null default 0,
  min_withdraw_coins int not null default 1000,
  kyc_status text not null default 'pending',
  updated_at timestamptz not null default now()
);

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  amount_coins int not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- Configuración Global
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  master_account_id uuid references public.profiles(id),
  live_commission_rate numeric(4,2) default 0.10, -- 10%
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Otros (Chat / Soundboard)
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.live_chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  message text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.live_soundboard_audios (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.live_sessions(id) on delete cascade,
  url text not null,
  name text not null,
  duration_sec int,
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Índices para Performance
-- ─────────────────────────────────────────────────────────────────────────────
create index if not exists idx_sessions_host on public.live_sessions(host_id, status);
create index if not exists idx_transactions_user on public.wallet_transactions(user_id, created_at desc);
create index if not exists idx_chat_session on public.live_chat_messages(session_id, created_at desc);
create index if not exists idx_gift_events_session on public.live_gift_events(session_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Seguridad (RLS)
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.live_sessions enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.gift_catalog enable row level security;
alter table public.live_gift_events enable row level security;
alter table public.live_chat_messages enable row level security;
alter table public.live_access enable row level security;

-- Políticas de Perfiles
create policy "Public profiles are viewable by everyone." on public.profiles for select using (true);
create policy "Users can update own profile." on public.profiles for update using (auth.uid() = id);

-- Políticas de Sesiones
create policy "Anyone can view live sessions." on public.live_sessions for select using (true);
create policy "Hosts can manage own sessions." on public.live_sessions for all using (auth.uid() = host_id);

-- Políticas de Billetera
create policy "Users can view own wallet." on public.wallets for select using (auth.uid() = user_id);
create policy "Users can view own transactions." on public.wallet_transactions for select using (auth.uid() = user_id);

-- Políticas de Chat
create policy "Messages are viewable by session participants." on public.live_chat_messages for select using (true);
create policy "Authenticated users can post messages." on public.live_chat_messages for insert with check (auth.uid() = user_id);

-- Políticas de live_access (mismo criterio que migrations/20260401120000_rls_splinter_hardening.sql)
create policy "gp_live_access_select" on public.live_access for select to authenticated using (
  user_id = auth.uid()
  or exists (
    select 1 from public.live_sessions s
    where s.id = live_access.session_id and s.host_id = auth.uid()
  )
);
create policy "gp_live_access_insert_self" on public.live_access for insert to authenticated with check (user_id = auth.uid());
create policy "gp_live_access_update" on public.live_access for update to authenticated using (
  user_id = auth.uid()
  or exists (
    select 1 from public.live_sessions s
    where s.id = live_access.session_id and s.host_id = auth.uid()
  )
) with check (
  user_id = auth.uid()
  or exists (
    select 1 from public.live_sessions s
    where s.id = live_access.session_id and s.host_id = auth.uid()
  )
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Lógica de Negocio (RPC) - Atomicity & Integrity
-- ─────────────────────────────────────────────────────────────────────────────

-- RPC: Envío de Regalo en Vivo (Estandarizado en available_balance)
create or replace function public.send_live_gift(
  p_session_id uuid,
  p_buyer_id uuid,
  p_gift_id uuid
)
returns table (ok boolean, coins int, streamer_id uuid, gift_event_id uuid, tx_purchase_id uuid)
language plpgsql security definer
as $$
declare
  v_host_id uuid;
  v_title text;
  v_coins int;
  v_fee_rate numeric;
  v_fee_coins int;
  v_net_coins int;
  v_treasury_id uuid;
  v_gift_name text;
  v_gift_emoji text;
  v_purchase_tx_id uuid;
  v_event_id uuid;
begin
  -- Config Global
  select master_account_id, live_commission_rate into v_treasury_id, v_fee_rate from public.app_settings limit 1;
  if v_treasury_id is null then raise exception 'Tesorería no configurada'; end if;

  -- Sesión & Regalo
  select host_id, title into v_host_id, v_title from public.live_sessions where id = p_session_id;
  select price_coins, name, emoji into v_coins, v_gift_name, v_gift_emoji from public.gift_catalog where id = p_gift_id and is_active = true;

  if v_host_id is null then raise exception 'Sesión no encontrada'; end if;
  if v_coins is null then raise exception 'Regalo inválido'; end if;
  if p_buyer_id = v_host_id then raise exception 'Autocompra no permitida'; end if;

  -- Cálculos
  v_fee_coins := floor(v_coins::numeric * v_fee_rate)::int;
  v_net_coins := v_coins - v_fee_coins;

  -- TRANSACCIÓN (Locking virtual via SQL)
  -- 1. Debitar comprador
  update public.wallets set available_balance = available_balance - v_coins, balance = balance - v_coins 
  where user_id = p_buyer_id and available_balance >= v_coins;
  if not found then raise exception 'Saldo insuficiente'; end if;

  -- 2. Acreditar streamer
  update public.wallets set available_balance = available_balance + v_net_coins, balance = balance + v_net_coins where user_id = v_host_id;
  
  -- 3. Acreditar tesorería
  update public.wallets set available_balance = available_balance + v_fee_coins, balance = balance + v_fee_coins where user_id = v_treasury_id;

  -- 4. Ledger
  insert into public.wallet_transactions (user_id, amount, type, description, metadata)
  values (p_buyer_id, -v_coins, 'gift_sent', format('Regalo: %s', v_gift_name), jsonb_build_object('gift_id', p_gift_id, 'session_id', p_session_id));
  
  insert into public.wallet_transactions (user_id, amount, type, description, metadata)
  values (v_host_id, v_net_coins, 'gift_received', format('Regalo de Live: %s', v_gift_name), jsonb_build_object('buyer_id', p_buyer_id, 'session_id', p_session_id))
  returning id into v_purchase_tx_id;

  -- 5. Evento
  insert into public.live_gift_events (session_id, sender_id, streamer_id, gift_id, coins, tx_purchase_id)
  values (p_session_id, p_buyer_id, v_host_id, p_gift_id, v_coins, v_purchase_tx_id)
  returning id into v_event_id;

  ok := true; coins := v_coins; streamer_id := v_host_id; gift_event_id := v_event_id; tx_purchase_id := v_purchase_tx_id;
  return next;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. Seed Data (Opcional pero recomendado por The Architect)
-- ─────────────────────────────────────────────────────────────────────────────

insert into public.gift_catalog (name, emoji, price_coins, sort_order, rarity, animation_key)
values
  ('Rosa', '🌹', 5, 10, 'common', 'rose'),
  ('Helado', '🍦', 15, 30, 'common', 'icecream'),
  ('Diamante', '💎', 200, 90, 'epic', 'diamond'),
  ('Corona', '👑', 500, 100, 'epic', 'crown'),
  ('León', '🦁', 5000, 130, 'mythic', 'lion')
on conflict (name) do nothing;

insert into public.coin_packages (title, coins, price_mxn_cents, sort_order)
values
  ('Paquete Mini', 500, 4900, 10),
  ('Paquete Pro', 2500, 19900, 30)
on conflict do nothing;

insert into public.app_settings (id, master_account_id, live_commission_rate)
values (1, null, 0.10)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
