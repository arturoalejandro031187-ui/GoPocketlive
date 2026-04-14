-- RPCs y tablas faltantes en proyecto Live (horas extra + reacciones + monetización parcial)
-- Idempotente donde aplica.

-- ─── Horas extra / uso diario (dominio Live junto con wallets) ───────────────
create table if not exists live_extra_hours (
  user_id uuid primary key references profiles(id) on delete cascade,
  minutes_balance int not null default 0 check (minutes_balance >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists live_daily_usage (
  user_id uuid not null references profiles(id) on delete cascade,
  usage_date date not null,
  minutes_used int not null default 0 check (minutes_used >= 0),
  primary key (user_id, usage_date)
);

create index if not exists idx_live_daily_usage_date on live_daily_usage(usage_date);

-- Catálogo alineado con lib/live/hours.ts LIVE_PACKAGES; price_coins = price_mxn * 10
create table if not exists live_hour_catalog (
  package_id text primary key,
  minutes int not null,
  price_mxn int not null,
  price_coins int not null check (price_coins > 0)
);

insert into live_hour_catalog (package_id, minutes, price_mxn, price_coins) values
  ('h1', 60, 59, 590),
  ('h2', 120, 109, 1090),
  ('h3', 180, 149, 1490),
  ('h4', 240, 179, 1790),
  ('h5', 300, 199, 1990),
  ('h10', 600, 349, 3490),
  ('h15', 900, 479, 4790),
  ('h20', 1200, 599, 5990),
  ('h25', 1500, 729, 7290),
  ('h30', 1800, 849, 8490),
  ('h35', 2100, 969, 9690),
  ('h40', 2400, 1079, 10790),
  ('h50', 3000, 1299, 12990),
  ('h100', 6000, 2299, 22990)
on conflict (package_id) do update set
  minutes = excluded.minutes,
  price_mxn = excluded.price_mxn,
  price_coins = excluded.price_coins;

create or replace function purchase_live_hours(
  p_user_id uuid,
  p_package_id text,
  p_minutes int,
  p_price_mxn int,
  p_hours_label text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pkg record;
  v_wallet record;
  v_new_balance int;
  v_price int;
begin
  select * into v_pkg
  from live_hour_catalog
  where package_id = p_package_id
    and minutes = p_minutes
    and price_mxn = p_price_mxn;

  if v_pkg.package_id is null then
    return jsonb_build_object('error', 'Paquete no válido', 'status', 400);
  end if;

  v_price := v_pkg.price_coins;

  select * into v_wallet
  from wallets
  where user_id = p_user_id
  for update;

  if v_wallet.user_id is null then
    return jsonb_build_object('error', 'Monedero no encontrado', 'status', 404);
  end if;

  if coalesce(v_wallet.available_balance, 0) < v_price then
    return jsonb_build_object('error', 'Saldo insuficiente', 'status', 400);
  end if;

  update wallets
  set available_balance = available_balance - v_price,
      balance = balance - v_price,
      updated_at = now()
  where user_id = p_user_id;

  insert into wallet_transactions (user_id, amount, type, description, metadata)
  values (
    p_user_id,
    -v_price,
    'live_hours_purchase',
    format('Compra de horas Live (%s h)', coalesce(p_hours_label, '—')),
    jsonb_build_object(
      'package_id', p_package_id,
      'minutes', p_minutes,
      'price_mxn', p_price_mxn,
      'price_coins', v_price
    )
  );

  insert into live_extra_hours (user_id, minutes_balance, updated_at)
  values (p_user_id, v_pkg.minutes, now())
  on conflict (user_id) do update set
    minutes_balance = live_extra_hours.minutes_balance + excluded.minutes_balance,
    updated_at = now()
  returning minutes_balance into v_new_balance;

  return jsonb_build_object(
    'minutes_added', v_pkg.minutes,
    'new_balance_minutes', v_new_balance,
    'new_pocket_cash', (select balance from wallets where user_id = p_user_id)
  );
end;
$$;

revoke all on function purchase_live_hours(uuid, text, int, int, text) from public;

create or replace function increment_live_reaction_score(
  p_session_id uuid,
  p_count int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  n int := greatest(1, least(coalesce(p_count, 1), 50));
begin
  update live_sessions
  set reaction_score = coalesce(reaction_score, 0) + n,
      updated_at = now()
  where id = p_session_id;
end;
$$;

revoke all on function increment_live_reaction_score(uuid, int) from public;
