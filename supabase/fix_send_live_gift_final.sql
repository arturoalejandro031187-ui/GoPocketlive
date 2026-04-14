-- CORRECCIÓN DEFINITIVA v6: send_live_gift
-- Fix: Si la comision es 0, no insertar transaccion de plataforma (evita CHECK constraint)

create or replace function send_live_gift(p_session_id uuid, p_buyer_id uuid, p_gift_id uuid)
returns table (ok boolean, coins int, streamer_id uuid, gift_event_id uuid, tx_purchase_id uuid)
language plpgsql security definer as $$
declare
  v_host_id uuid; v_title text; v_coins int; v_fee_rate numeric; v_fee_coins int; v_net_coins int;
  v_treasury_user_id uuid; v_gift_name text; v_gift_emoji text; v_event_id uuid; v_buyer_balance numeric;
begin
  select master_account_id, live_commission_rate into v_treasury_user_id, v_fee_rate from app_settings limit 1;
  if v_treasury_user_id is null then raise exception 'Cuenta maestra no configurada'; end if;

  select host_id, title into v_host_id, v_title from live_sessions where id = p_session_id;
  if v_host_id is null then raise exception 'Sesion no encontrada'; end if;
  if p_buyer_id = v_host_id then raise exception 'No puedes comprarte a ti mismo'; end if;

  select price_coins, name, emoji into v_coins, v_gift_name, v_gift_emoji from gift_catalog where id = p_gift_id and is_active = true;
  if v_coins is null or v_coins <= 0 then raise exception 'Regalo invalido'; end if;

  select balance into v_buyer_balance from wallets where user_id = p_buyer_id;
  if v_buyer_balance is null then raise exception 'Monedero no encontrado'; end if;
  if v_buyer_balance < v_coins then raise exception 'Saldo insuficiente en PocketCash'; end if;

  v_fee_coins := floor(v_coins::numeric * coalesce(v_fee_rate, 0.10))::int;
  v_net_coins := v_coins - v_fee_coins;

  -- Descontar comprador
  update wallets set balance = balance - v_coins where user_id = p_buyer_id;

  -- Abonar streamer
  update wallets set balance = balance + v_net_coins where user_id = v_host_id;

  -- Transaccion del comprador (siempre existe)
  insert into wallet_transactions (wallet_id, type, amount, concept, reference_type, reference_id)
  values (p_buyer_id, 'debit', v_coins, 'Regalo enviado: ' || v_gift_name, 'order', p_gift_id::text);

  -- Transaccion del streamer (siempre existe si net_coins > 0)
  if v_net_coins > 0 then
    insert into wallet_transactions (wallet_id, type, amount, concept, reference_type, reference_id)
    values (v_host_id, 'credit', v_net_coins, 'Ingreso Regalo: ' || v_gift_name, 'order', p_buyer_id::text);
  end if;

  -- Comision de plataforma (SOLO si fee_coins > 0, evita CHECK constraint)
  if v_fee_coins > 0 then
    update wallets set balance = balance + v_fee_coins where user_id = v_treasury_user_id;

    insert into wallet_transactions (wallet_id, type, amount, concept, reference_type, reference_id)
    values (v_treasury_user_id, 'credit', v_fee_coins, 'Comision 10pct: ' || v_gift_name, 'order', v_host_id::text);
  end if;

  -- Evento
  insert into live_gift_events (session_id, sender_id, streamer_id, gift_id, coins, status)
  values (p_session_id, p_buyer_id, v_host_id, p_gift_id, v_coins, 'ok')
  returning id into v_event_id;

  ok := true; coins := v_coins; streamer_id := v_host_id; gift_event_id := v_event_id;
  return next;
end; $$;
