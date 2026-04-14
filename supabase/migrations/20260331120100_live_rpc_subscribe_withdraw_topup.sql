-- subscribe_to_streamer, request_withdrawal, apply_wallet_topup (proyecto Live)

create or replace function subscribe_to_streamer(
  p_streamer_id uuid,
  p_user_id uuid,
  p_plan_id uuid
)
returns table (ok boolean, subscription_id uuid)
language plpgsql
security definer
set search_path = public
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
  if v_fee_bps > 5000 then v_fee_bps := 5000; end if;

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

  update wallets set available_balance = available_balance - v_plan.price_coins, balance = balance - v_plan.price_coins
  where user_id = p_user_id;

  update wallets set available_balance = available_balance + v_net_coins, balance = balance + v_net_coins
  where user_id = p_streamer_id;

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

create or replace function request_withdrawal(
  p_user_id uuid,
  p_amount_coins int
)
returns table (ok boolean, request_id uuid)
language plpgsql
security definer
set search_path = public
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

create or replace function apply_wallet_topup(
  p_topup_id uuid,
  p_provider_ref text
)
returns table (ok boolean, user_id uuid, coins int, topup_id uuid)
language plpgsql
security definer
set search_path = public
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
