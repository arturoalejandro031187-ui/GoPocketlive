-- ═══════════════════════════════════════════════════════════════════════════════
-- SQL DE CONFIGURACIÓN MAESTRA: CENTRALIZACIÓN DE COMISIONES (10%)
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. EXTENSIÓN DE CONFIGURACIÓN GLOBAL
-- Añadimos la columna para la cuenta maestra si no existe.
alter table app_settings add column if not exists master_account_id uuid references profiles(id);
alter table app_settings add column if not exists live_commission_rate numeric default 0.10;

-- 2. DESIGNACIÓN DE CUENTA MAESTRA (Opcional: puedes cambiar este ID por el definitivo)
-- Por ahora, usaremos el ID de Alejandro Dorantes como Tesorería Maestra por defecto 
-- hasta que el usuario designe una cuenta oficial.
update app_settings 
set master_account_id = '86f3aca0-5d8d-41e6-923c-bd5e014c9abd',
    live_commission_rate = 0.10
where id = 1;

-- 3. REPARACIÓN DEL RPC DE REGALOS (send_live_gift)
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
  -- Obtener Tesorería y Tasa de Comisión de app_settings
  select master_account_id, live_commission_rate 
    into v_treasury_user_id, v_fee_rate
  from app_settings limit 1;

  if v_treasury_user_id is null then
    raise exception 'Cuenta maestra no configurada en app_settings';
  end if;

  -- Session
  select host_id, title into v_host_id, v_title
  from live_sessions where id = p_session_id;

  if v_host_id is null then raise exception 'Sesión no encontrada'; end if;
  if p_buyer_id = v_host_id then raise exception 'No puedes comprarte a ti mismo'; end if;

  -- Gift
  select price_coins, name, emoji into v_coins, v_gift_name, v_gift_emoji
  from gift_catalog where id = p_gift_id and is_active = true;

  if v_coins is null or v_coins <= 0 then raise exception 'Regalo inválido o inactivo'; end if;

  -- Cálculos
  v_fee_coins := floor(v_coins::numeric * v_fee_rate)::int;
  v_net_coins := v_coins - v_fee_coins;

  -- Update Wallets (Deducir Comprador, Acreditar Streamer, Acreditar Tesorería)
  update wallets set pocket_cash = pocket_cash - v_coins, balance = balance - v_coins where user_id = p_buyer_id;
  update wallets set pocket_cash = pocket_cash + v_net_coins, balance = balance + v_net_coins where user_id = v_host_id;
  update wallets set pocket_cash = pocket_cash + v_fee_coins, balance = balance + v_fee_coins where user_id = v_treasury_user_id;

  -- Ledger
  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (p_buyer_id, -v_coins, 'gift_sent', format('Regalo: %s', v_gift_name), jsonb_build_object('gift_id', p_gift_id));
  
  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (v_host_id, v_net_coins, 'gift_received', format('Ingreso Regalo: %s', v_gift_name), jsonb_build_object('buyer_id', p_buyer_id));

  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (v_treasury_user_id, v_fee_coins, 'platform_fee', format('Comisión Regalo (%s%): %s', (v_fee_rate*100)::text, v_gift_name), jsonb_build_object('streamer_id', v_host_id));

  -- Evento
  insert into live_gift_events (session_id, sender_id, streamer_id, gift_id, coins, tx_purchase_id, status)
  values (p_session_id, p_buyer_id, v_host_id, p_gift_id, v_coins, v_purchase_tx_id, 'ok')
  returning id into v_event_id;

  ok := true; coins := v_coins; streamer_id := v_host_id; gift_event_id := v_event_id;
  return next;
end;
$$;

-- 4. REPARACIÓN DEL RPC DE SUSCRIPCIONES (subscribe_to_streamer)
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
  v_fee_rate numeric;
  v_fee_coins int;
  v_net_coins int;
  v_treasury_user_id uuid;
  v_sub_id uuid;
begin
  -- Obtener Tesorería y Tasa de Comisión
  select master_account_id, live_commission_rate 
    into v_treasury_user_id, v_fee_rate
  from app_settings limit 1;

  select * into v_plan from subscription_plans where id = p_plan_id;
  if v_plan.id is null then raise exception 'Plan inválido'; end if;

  v_fee_coins := floor(v_plan.price_coins::numeric * v_fee_rate)::int;
  v_net_coins := v_plan.price_coins - v_fee_coins;

  -- Wallets
  update wallets set pocket_cash = pocket_cash - v_plan.price_coins, balance = balance - v_plan.price_coins where user_id = p_user_id;
  update wallets set pocket_cash = pocket_cash + v_net_coins, balance = balance + v_net_coins where user_id = p_streamer_id;
  update wallets set pocket_cash = pocket_cash + v_fee_coins, balance = balance + v_fee_coins where user_id = v_treasury_user_id;

  -- Transactions
  insert into wallet_transactions (user_id, amount, type, description) 
  values (p_user_id, -v_plan.price_coins, 'subscription', format('Sub: %s', v_plan.title));
  
  insert into wallet_transactions (user_id, amount, type, description) 
  values (p_streamer_id, v_net_coins, 'subscription_income', format('Nueva Sub: %s', v_plan.title));

  insert into wallet_transactions (user_id, amount, type, description) 
  values (v_treasury_user_id, v_fee_coins, 'platform_fee', format('Comisión Sub: %s', v_plan.title));

  insert into subscriptions (streamer_id, user_id, plan_id, started_at, renew_at)
  values (p_streamer_id, p_user_id, p_plan_id, now(), now() + interval '30 days')
  on conflict (streamer_id, user_id) do update set plan_id = excluded.plan_id, started_at=now()
  returning id into v_sub_id;

  ok := true; subscription_id := v_sub_id; return next;
end;
$$;
