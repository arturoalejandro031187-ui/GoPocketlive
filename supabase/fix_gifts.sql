-- ═══════════════════════════════════════════════════════════════════════════════
-- SQL DE REPARACIÓN: Regalos GoPocket Live
-- ═══════════════════════════════════════════════════════════════════════════════
-- Instrucciones: Copia y ejecuta este SQL en el SQL Editor de tu Dashboard de Supabase.

-- 1. Asegurar que las tablas de monetización existan
create table if not exists gift_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  emoji text not null default '🎁',
  price_coins int not null check (price_coins > 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  rarity text,
  animation_key text,
  cooldown_ms int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

-- 2. FUNCIÓN RPC CORREGIDA (Usa 'pocket_cash' y 'app_settings')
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
  v_fee_rate numeric;
  v_fee_coins int;
  v_net_coins int;
  v_treasury_user_id uuid;
  v_gift_name text;
  v_gift_emoji text;
  v_buyer_wallet record;
  v_seller_wallet record;
  v_purchase_tx_id uuid;
  v_event_id uuid;
begin
  -- Configuración de Tesorería (Alejandro Dorantes)
  v_treasury_user_id := '86f3aca0-5d8d-41e6-923c-bd5e014c9abd';

  -- Session
  select host_id, title into v_host_id, v_title
  from live_sessions where id = p_session_id;

  if v_host_id is null then raise exception 'Sesión no encontrada'; end if;
  if p_buyer_id = v_host_id then raise exception 'No puedes comprarte a ti mismo'; end if;

  -- Gift
  select price_coins, name, emoji into v_coins, v_gift_name, v_gift_emoji
  from gift_catalog where id = p_gift_id and is_active = true;

  if v_coins is null or v_coins <= 0 then raise exception 'Regalo inválido o inactivo'; end if;

  -- Comisión (10% fijo para Live)
  v_fee_rate := 0.10; -- 10%
  v_fee_coins := floor(v_coins::numeric * v_fee_rate)::int;
  v_net_coins := v_coins - v_fee_coins;

  -- Lock wallets (Usando 'pocket_cash')
  select * into v_buyer_wallet from wallets where user_id = p_buyer_id for update;
  if v_buyer_wallet.user_id is null then raise exception 'Monedero del comprador no encontrado'; end if;
  if coalesce(v_buyer_wallet.pocket_cash, 0) < v_coins then raise exception 'Saldo insuficiente en PocketCash'; end if;

  -- Apply balance changes
  update wallets set pocket_cash = pocket_cash - v_coins, balance = balance - v_coins where user_id = p_buyer_id;
  update wallets set pocket_cash = pocket_cash + v_net_coins, balance = balance + v_net_coins where user_id = v_host_id;
  
  if v_fee_coins > 0 then
    update wallets set pocket_cash = pocket_cash + v_fee_coins, balance = balance + v_fee_coins where user_id = v_treasury_user_id;
  end if;

  -- Ledger
  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (p_buyer_id, -v_coins, 'gift_sent', format('Regalo: %s', v_gift_name), jsonb_build_object('gift_id', p_gift_id));
  
  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (v_host_id, v_net_coins, 'gift_received', format('Regalo recibido: %s', v_gift_name), jsonb_build_object('buyer_id', p_buyer_id));

  if v_fee_coins > 0 then
    insert into wallet_transactions (user_id, amount, type, description, metadata)
    values (v_treasury_user_id, v_fee_coins, 'platform_fee', format('Comisión Regalo: %s', v_gift_name), jsonb_build_object('streamer_id', v_host_id));
  end if;

  -- Evento
  insert into live_gift_events (session_id, sender_id, streamer_id, gift_id, coins, tx_purchase_id, status)
  values (p_session_id, p_buyer_id, v_host_id, p_gift_id, v_coins, v_purchase_tx_id, 'ok')
  returning id into v_event_id;

  ok := true; coins := v_coins; streamer_id := v_host_id; gift_event_id := v_event_id;
  return next;
end;
$$;
