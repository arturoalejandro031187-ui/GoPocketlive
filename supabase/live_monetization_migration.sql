-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live: Monetización (Regalos / Eventos de regalos)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Ejecuta este SQL en el Supabase SQL Editor.
--
-- Incluye:
-- - gift_catalog: catálogo de regalos (precio en PocketCash/coins)
-- - live_gift_events: eventos normalizados de regalos por sesión
--
-- Nota: Este archivo es idempotente (IF NOT EXISTS / ON CONFLICT).

-- ─────────────────────────────────────────────────────────────────────────────
-- Catálogo de regalos
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists gift_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text not null default '🎁',
  price_coins int not null check (price_coins > 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  rarity text,
  animation_key text,
  cooldown_ms int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(name)
);

create index if not exists idx_gift_catalog_active on gift_catalog(is_active, sort_order);

-- Seed inicial (puedes editar precios/orden después)
insert into gift_catalog (name, emoji, price_coins, sort_order, rarity, animation_key)
values
  ('Rosa', '🌹', 5, 10, 'common', 'rose'),
  ('Estrella', '⭐', 10, 20, 'common', 'star'),
  ('Helado', '🍦', 15, 30, 'common', 'icecream'),
  ('Paleta', '🍭', 20, 40, 'common', 'lollipop'),
  ('Rayo', '⚡', 25, 50, 'common', 'zap'),
  ('Globo', '🎈', 30, 60, 'common', 'balloon'),
  ('Fuego', '🔥', 50, 70, 'rare', 'fire'),
  ('Espada', '⚔️', 100, 80, 'rare', 'sword'),
  ('Diamante', '💎', 200, 90, 'epic', 'diamond'),
  ('Corona', '👑', 500, 100, 'epic', 'crown'),
  ('Cohete', '🚀', 1000, 110, 'legendary', 'rocket'),
  ('Castillo', '🏰', 2500, 120, 'legendary', 'castle'),
  ('León', '🦁', 5000, 130, 'mythic', 'lion')
on conflict (name) do update
set emoji = excluded.emoji,
    price_coins = excluded.price_coins,
    sort_order = excluded.sort_order,
    rarity = excluded.rarity,
    animation_key = excluded.animation_key,
    updated_at = now();

-- ─────────────────────────────────────────────────────────────────────────────
-- Eventos de regalos (normalizado, no depender de metadata)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists live_gift_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  sender_id uuid not null,
  streamer_id uuid not null,
  gift_id uuid not null references gift_catalog(id),
  coins int not null check (coins > 0),
  tx_purchase_id uuid,
  status text not null default 'ok' check (status in ('ok','failed','refunded')),
  created_at timestamptz not null default now()
);

create index if not exists idx_live_gift_events_session on live_gift_events(session_id, created_at desc);
create index if not exists idx_live_gift_events_streamer on live_gift_events(streamer_id, created_at desc);
create index if not exists idx_live_gift_events_sender on live_gift_events(sender_id, created_at desc);

-- RLS: lectura pública para mostrar feed/leaderboard (control de abuso se hace en API)
alter table gift_catalog enable row level security;
alter table live_gift_events enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='gift_catalog' and policyname='gift_catalog_read') then
    create policy "gift_catalog_read" on gift_catalog for select using (true);
  end if;

  if not exists (select 1 from pg_policies where schemaname='public' and tablename='live_gift_events' and policyname='live_gift_events_read') then
    create policy "live_gift_events_read" on live_gift_events for select using (true);
  end if;
end$$;

-- Realtime (opcional, recomendado para que el feed sea instantáneo)
-- Nota: si ya existe publicación, estos ALTER son seguros.
alter publication supabase_realtime add table gift_catalog;
alter publication supabase_realtime add table live_gift_events;

-- ─────────────────────────────────────────────────────────────────────────────
-- Recargas PocketCash (cash-in) - Conekta
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists coin_packages (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  coins int not null check (coins > 0),
  price_mxn_cents int not null check (price_mxn_cents > 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_coin_packages_active on coin_packages(is_active, sort_order);

insert into coin_packages (title, coins, price_mxn_cents, sort_order)
values
  ('Paquete Mini', 500, 4900, 10),
  ('Paquete Plus', 1200, 9900, 20),
  ('Paquete Pro', 2500, 19900, 30)
on conflict do nothing;

create table if not exists wallet_topups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  package_id uuid not null references coin_packages(id),
  amount_mxn_cents int not null check (amount_mxn_cents > 0),
  coins_granted int not null check (coins_granted > 0),
  provider text not null default 'conekta',
  provider_ref text,
  status text not null default 'pending' check (status in ('pending','paid','failed','cancelled','refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- Si la tabla ya existía, asegurar columnas nuevas
alter table wallet_topups add column if not exists provider_ref text;
alter table wallet_topups add column if not exists status text;
alter table wallet_topups add column if not exists paid_at timestamptz;

create unique index if not exists uq_wallet_topups_provider_ref on wallet_topups(provider, provider_ref) where provider_ref is not null;
create index if not exists idx_wallet_topups_user on wallet_topups(user_id, created_at desc);

alter table coin_packages enable row level security;
alter table wallet_topups enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='coin_packages' and policyname='coin_packages_read') then
    create policy "coin_packages_read" on coin_packages for select using (true);
  end if;
end$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Suscripciones (MVP con PocketCash; Conekta recurrente después)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists subscription_plans (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null,
  title text not null,
  price_coins int not null check (price_coins > 0),
  perks jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subscription_plans_streamer on subscription_plans(streamer_id, is_active, sort_order);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null,
  user_id uuid not null,
  plan_id uuid not null references subscription_plans(id),
  status text not null default 'active' check (status in ('active','cancelled','expired')),
  started_at timestamptz not null default now(),
  renew_at timestamptz,
  provider text not null default 'pocketcash',
  created_at timestamptz not null default now(),
  unique(streamer_id, user_id)
);

create index if not exists idx_subscriptions_streamer on subscriptions(streamer_id, status, started_at desc);
create index if not exists idx_subscriptions_user on subscriptions(user_id, status, started_at desc);

alter table subscription_plans enable row level security;
alter table subscriptions enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='subscription_plans' and policyname='subscription_plans_read') then
    create policy "subscription_plans_read" on subscription_plans for select using (true);
  end if;
end$$;

-- RPC: suscribirse (atómico)
create or replace function subscribe_to_streamer(
  p_streamer_id uuid,
  p_user_id uuid,
  p_plan_id uuid
)
returns table (ok boolean, subscription_id uuid)
language plpgsql
security definer
as $$
declare
  v_plan record;
  v_wallet record;
  v_fee_bps int;
  v_fee_coins int;
  v_net_coins int;
  v_treasury_user_id uuid;
  v_treasury_wallet record;
  v_sub_id uuid;
begin
  if p_streamer_id = p_user_id then
    raise exception 'No puedes suscribirte a ti mismo';
  end if;

  select * into v_plan
  from subscription_plans
  where id = p_plan_id
    and streamer_id = p_streamer_id
    and is_active = true;

  if v_plan.id is null then
    raise exception 'Plan inválido';
  end if;

  select * into v_wallet
  from wallets
  where user_id = p_user_id
  for update;

  if v_wallet.user_id is null then
    raise exception 'Monedero no encontrado';
  end if;

  if coalesce(v_wallet.available_balance, 0) < v_plan.price_coins then
    raise exception 'Saldo insuficiente';
  end if;

  -- Comisión: override por streamer o global (platform_settings)
  select platform_fee_bps into v_fee_bps
  from streamer_revenue_settings
  where streamer_id = p_streamer_id;

  if v_fee_bps is null then
    select coalesce((value->>'bps')::int, 0) into v_fee_bps
    from platform_settings
    where key = 'platform_fee_bps';
  end if;

  v_fee_bps := coalesce(v_fee_bps, 0);
  if v_fee_bps < 0 then v_fee_bps := 0; end if;
  if v_fee_bps > 5000 then v_fee_bps := 5000; end if; -- cap 50%

  v_fee_coins := floor((v_plan.price_coins::numeric * v_fee_bps::numeric) / 10000)::int;
  v_net_coins := v_plan.price_coins - v_fee_coins;

  select (value->>'user_id')::uuid into v_treasury_user_id
  from platform_settings
  where key = 'treasury_user_id';

  if v_fee_coins > 0 and v_treasury_user_id is not null then
    select * into v_treasury_wallet
    from wallets
    where user_id = v_treasury_user_id
    for update;
    if v_treasury_wallet.user_id is null then
      v_fee_coins := 0;
      v_net_coins := v_plan.price_coins;
    end if;
  else
    v_fee_coins := 0;
    v_net_coins := v_plan.price_coins;
  end if;

  -- Debitar viewer
  update wallets set available_balance = available_balance - v_plan.price_coins, balance = balance - v_plan.price_coins
  where user_id = p_user_id;

  -- Acreditar streamer neto
  update wallets set available_balance = available_balance + v_net_coins, balance = balance + v_net_coins
  where user_id = p_streamer_id;

  -- Acreditar plataforma fee
  if v_fee_coins > 0 and v_treasury_user_id is not null then
    update wallets set available_balance = available_balance + v_fee_coins, balance = balance + v_fee_coins
    where user_id = v_treasury_user_id;
  end if;

  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (
    p_user_id,
    -v_plan.price_coins,
    'subscription',
    format('Suscripción: %s', v_plan.title),
    jsonb_build_object('streamer_id', p_streamer_id::text, 'plan_id', p_plan_id::text, 'fee_bps', v_fee_bps, 'fee_coins', v_fee_coins)
  );

  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (
    p_streamer_id,
    v_net_coins,
    'subscription_income',
    format('Suscriptor nuevo: %s', v_plan.title),
    jsonb_build_object('user_id', p_user_id::text, 'plan_id', p_plan_id::text, 'fee_bps', v_fee_bps, 'fee_coins', v_fee_coins)
  );

  if v_fee_coins > 0 and v_treasury_user_id is not null then
    insert into wallet_transactions (user_id, amount, type, description, metadata)
    values (
      v_treasury_user_id,
      v_fee_coins,
      'platform_fee',
      format('Comisión plataforma (sub): %s', v_plan.title),
      jsonb_build_object('user_id', p_user_id::text, 'streamer_id', p_streamer_id::text, 'plan_id', p_plan_id::text, 'fee_bps', v_fee_bps)
    );
  end if;

  insert into subscriptions (streamer_id, user_id, plan_id, status, started_at, renew_at, provider)
  values (p_streamer_id, p_user_id, p_plan_id, 'active', now(), now() + interval '30 days', 'pocketcash')
  on conflict (streamer_id, user_id)
  do update set plan_id = excluded.plan_id, status='active', started_at=now(), renew_at=now() + interval '30 days'
  returning id into v_sub_id;

  ok := true;
  subscription_id := v_sub_id;
  return next;
end;
$$;

revoke all on function subscribe_to_streamer(uuid, uuid, uuid) from public;

-- ─────────────────────────────────────────────────────────────────────────────
-- Retiros (base para futuro payout con Conekta)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists streamer_revenue_settings (
  streamer_id uuid primary key,
  platform_fee_bps int not null default 0,
  min_withdraw_coins int not null default 1000,
  hold_days int not null default 0,
  country text default 'MX',
  currency text default 'MXN',
  kyc_status text not null default 'pending' check (kyc_status in ('pending','verified','rejected')),
  payout_account_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Ajustes globales de plataforma (para comisión configurable)
create table if not exists platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table platform_settings enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='platform_settings' and policyname='platform_settings_read') then
    create policy "platform_settings_read" on platform_settings for select using (true);
  end if;
end$$;

-- Defaults (editar desde panel admin):
-- - platform_fee_bps: comisión global en basis points (1000 = 10%)
-- - treasury_user_id: UUID del usuario/monedero de la plataforma (recibe la comisión)
insert into platform_settings (key, value)
values
  ('platform_fee_bps', jsonb_build_object('bps', 0)),
  ('treasury_user_id', jsonb_build_object('user_id', null))
on conflict (key) do nothing;

create table if not exists withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  amount_coins int not null check (amount_coins > 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid','cancelled')),
  provider text not null default 'conekta',
  provider_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_withdrawal_requests_user on withdrawal_requests(user_id, created_at desc);

alter table streamer_revenue_settings enable row level security;
alter table withdrawal_requests enable row level security;

-- Lectura: el usuario puede ver sus retiros
do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='withdrawal_requests' and policyname='withdrawals_read_own') then
    create policy "withdrawals_read_own" on withdrawal_requests for select using (auth.uid() = user_id);
  end if;
end$$;

-- RPC: solicitar retiro (mueve available -> held)
create or replace function request_withdrawal(
  p_user_id uuid,
  p_amount_coins int
)
returns table (ok boolean, request_id uuid)
language plpgsql
security definer
as $$
declare
  v_wallet record;
  v_id uuid;
begin
  if p_amount_coins is null or p_amount_coins <= 0 then
    raise exception 'Monto inválido';
  end if;

  select * into v_wallet
  from wallets
  where user_id = p_user_id
  for update;

  if v_wallet.user_id is null then
    raise exception 'Monedero no encontrado';
  end if;

  if coalesce(v_wallet.available_balance, 0) < p_amount_coins then
    raise exception 'Saldo insuficiente';
  end if;

  update wallets
  set available_balance = available_balance - p_amount_coins,
      held_balance = coalesce(held_balance, 0) + p_amount_coins
  where user_id = p_user_id;

  insert into withdrawal_requests (user_id, amount_coins, status, provider)
  values (p_user_id, p_amount_coins, 'pending', 'conekta')
  returning id into v_id;

  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (
    p_user_id,
    -p_amount_coins,
    'withdrawal_request',
    'Solicitud de retiro',
    jsonb_build_object('withdrawal_request_id', v_id::text)
  );

  ok := true;
  request_id := v_id;
  return next;
end;
$$;

revoke all on function request_withdrawal(uuid, int) from public;


-- ─────────────────────────────────────────────────────────────────────────────
-- RPC: envío atómico de regalo en vivo
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function send_live_gift(
  p_session_id uuid,
  p_buyer_id uuid,
  p_gift_id uuid
)
returns table (
  ok boolean,
  coins int,
  streamer_id uuid,
  gift_event_id uuid,
  tx_purchase_id uuid
)
language plpgsql
security definer
as $$
declare
  v_host_id uuid;
  v_title text;
  v_coins int;
  v_fee_bps int;
  v_fee_coins int;
  v_net_coins int;
  v_treasury_user_id uuid;
  v_gift_name text;
  v_gift_emoji text;
  v_buyer_wallet record;
  v_seller_wallet record;
  v_treasury_wallet record;
  v_purchase_tx_id uuid;
  v_event_id uuid;
begin
  -- Session
  select host_id, title
    into v_host_id, v_title
  from live_sessions
  where id = p_session_id;

  if v_host_id is null then
    raise exception 'Sesión no encontrada';
  end if;

  if p_buyer_id = v_host_id then
    raise exception 'No puedes comprarte a ti mismo';
  end if;

  -- Gift
  select price_coins, name, emoji
    into v_coins, v_gift_name, v_gift_emoji
  from gift_catalog
  where id = p_gift_id
    and is_active = true;

  if v_coins is null or v_coins <= 0 then
    raise exception 'Regalo inválido o inactivo';
  end if;

  -- Comisión: override por streamer o global (platform_settings)
  select platform_fee_bps into v_fee_bps
  from streamer_revenue_settings
  where streamer_id = v_host_id;

  if v_fee_bps is null then
    select coalesce((value->>'bps')::int, 0) into v_fee_bps
    from platform_settings
    where key = 'platform_fee_bps';
  end if;

  v_fee_bps := coalesce(v_fee_bps, 0);
  if v_fee_bps < 0 then v_fee_bps := 0; end if;
  if v_fee_bps > 5000 then v_fee_bps := 5000; end if; -- cap 50%

  v_fee_coins := floor((v_coins::numeric * v_fee_bps::numeric) / 10000)::int;
  v_net_coins := v_coins - v_fee_coins;

  select (value->>'user_id')::uuid into v_treasury_user_id
  from platform_settings
  where key = 'treasury_user_id';

  -- Lock wallets
  select * into v_buyer_wallet
  from wallets
  where user_id = p_buyer_id
  for update;

  if v_buyer_wallet.user_id is null then
    raise exception 'Monedero del comprador no encontrado';
  end if;

  if coalesce(v_buyer_wallet.available_balance, 0) < v_coins then
    raise exception 'Saldo insuficiente';
  end if;

  select * into v_seller_wallet
  from wallets
  where user_id = v_host_id
  for update;

  if v_seller_wallet.user_id is null then
    raise exception 'Monedero del streamer no encontrado';
  end if;

  -- Lock treasury wallet if fee applies and treasury is configured
  if v_fee_coins > 0 and v_treasury_user_id is not null then
    select * into v_treasury_wallet
    from wallets
    where user_id = v_treasury_user_id
    for update;
    -- si no existe monedero de tesorería, no cobramos fee (para no “perder” coins)
    if v_treasury_wallet.user_id is null then
      v_fee_coins := 0;
      v_net_coins := v_coins;
    end if;
  else
    v_fee_coins := 0;
    v_net_coins := v_coins;
  end if;

  -- Apply balance changes
  update wallets
  set available_balance = available_balance - v_coins,
      balance = balance - v_coins
  where user_id = p_buyer_id;

  update wallets
  set available_balance = available_balance + v_net_coins,
      balance = balance + v_net_coins
  where user_id = v_host_id;

  if v_fee_coins > 0 and v_treasury_user_id is not null then
    update wallets
    set available_balance = available_balance + v_fee_coins,
        balance = balance + v_fee_coins
    where user_id = v_treasury_user_id;
  end if;

  -- Ledger
  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values
    (
      p_buyer_id,
      -v_coins,
      'gift_sent',
      format('Regalo en Live "%s": %s', coalesce(v_title, ''), coalesce(v_gift_name, 'Regalo')),
      jsonb_build_object(
        'session_id', p_session_id::text,
        'is_gift', true,
        'gift_id', p_gift_id::text,
        'item_name', v_gift_name,
        'emoji', v_gift_emoji,
        'streamer_id', v_host_id::text,
        'fee_bps', v_fee_bps,
        'fee_coins', v_fee_coins
      )
    )
  returning id into v_purchase_tx_id;

  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values
    (
      v_host_id,
      v_net_coins,
      'gift_received',
      format('Regalo recibido en Live "%s": %s', coalesce(v_title, ''), coalesce(v_gift_name, 'Regalo')),
      jsonb_build_object(
        'session_id', p_session_id::text,
        'is_gift', true,
        'gift_id', p_gift_id::text,
        'item_name', v_gift_name,
        'emoji', v_gift_emoji,
        'buyer_id', p_buyer_id::text,
        'fee_bps', v_fee_bps,
        'fee_coins', v_fee_coins
      )
    );

  if v_fee_coins > 0 and v_treasury_user_id is not null then
    insert into wallet_transactions (user_id, amount, type, description, metadata)
    values
      (
        v_treasury_user_id,
        v_fee_coins,
        'platform_fee',
        format('Comisión plataforma (gift): %s', coalesce(v_gift_name, 'Regalo')),
        jsonb_build_object(
          'session_id', p_session_id::text,
          'gift_id', p_gift_id::text,
          'buyer_id', p_buyer_id::text,
          'streamer_id', v_host_id::text,
          'fee_bps', v_fee_bps
        )
      );
  end if;

  -- Normalized event (for realtime + leaderboards)
  insert into live_gift_events (session_id, sender_id, streamer_id, gift_id, coins, tx_purchase_id, status)
  values (p_session_id, p_buyer_id, v_host_id, p_gift_id, v_coins, v_purchase_tx_id, 'ok')
  returning id into v_event_id;

  ok := true;
  coins := v_coins;
  streamer_id := v_host_id;
  gift_event_id := v_event_id;
  tx_purchase_id := v_purchase_tx_id;
  return next;
end;
$$;

-- Ejecutar como owner, no depender de RLS dentro del RPC
revoke all on function send_live_gift(uuid, uuid, uuid) from public;

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC: aplicar recarga (idempotente)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function apply_wallet_topup(
  p_topup_id uuid,
  p_provider_ref text
)
returns table (ok boolean, user_id uuid, coins int, topup_id uuid)
language plpgsql
security definer
as $$
declare
  v_topup record;
  v_wallet record;
begin
  select * into v_topup
  from wallet_topups
  where id = p_topup_id
  for update;

  if v_topup.id is null then
    raise exception 'Topup no encontrado';
  end if;

  if v_topup.status = 'paid' then
    ok := true;
    user_id := v_topup.user_id;
    coins := v_topup.coins_granted;
    topup_id := v_topup.id;
    return next;
  end if;

  if v_topup.status <> 'pending' then
    raise exception 'Topup no está pendiente';
  end if;

  select * into v_wallet
  from wallets
  where user_id = v_topup.user_id
  for update;

  if v_wallet.user_id is null then
    raise exception 'Monedero no encontrado';
  end if;

  update wallets
  set available_balance = available_balance + v_topup.coins_granted,
      balance = balance + v_topup.coins_granted
  where user_id = v_topup.user_id;

  update wallet_topups
  set status = 'paid',
      provider_ref = coalesce(p_provider_ref, provider_ref),
      paid_at = now()
  where id = v_topup.id;

  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (
    v_topup.user_id,
    v_topup.coins_granted,
    'topup',
    'Recarga PocketCash',
    jsonb_build_object(
      'topup_id', v_topup.id::text,
      'package_id', v_topup.package_id::text,
      'provider', v_topup.provider,
      'provider_ref', coalesce(p_provider_ref, v_topup.provider_ref)
    )
  );

  ok := true;
  user_id := v_topup.user_id;
  coins := v_topup.coins_granted;
  topup_id := v_topup.id;
  return next;
end;
$$;

revoke all on function apply_wallet_topup(uuid, text) from public;


