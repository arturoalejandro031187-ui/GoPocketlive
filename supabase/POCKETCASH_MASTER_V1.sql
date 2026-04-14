-- ══════════════════════════════════════════════════════════════════════════════
-- POCKETCASH STANDALONE MASTER DATABASE SCHEMA (V1.0)
-- Proyecto: xrvdhczenmpkypolcrwq (PocketCash Standalone)
-- ══════════════════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── 1. Wallets (Saldos) ──
CREATE TABLE IF NOT EXISTS wallets (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     TEXT NOT NULL UNIQUE, -- Debe coincidir con el UUID del Auth Project
  balance     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  currency    TEXT NOT NULL DEFAULT 'MXN',
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed')),
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id);

-- ── 2. Wallet Transactions (Libro Mayor) ──
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  wallet_id       TEXT NOT NULL,
  type            TEXT NOT NULL CHECK (type IN ('credit','debit')),
  amount          NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  concept         TEXT NOT NULL DEFAULT '',
  reference_type  TEXT NOT NULL DEFAULT 'topup',
  reference_id    TEXT,
  created_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_txn_wallet  ON wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_txn_ref     ON wallet_transactions(reference_type, reference_id);

-- ── 3. Merchants (Tiendas que aceptan PocketCash) ──
CREATE TABLE IF NOT EXISTS merchants (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id         TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  api_key         TEXT NOT NULL UNIQUE,
  api_secret_hash TEXT NOT NULL,
  webhook_url     TEXT,
  callback_url    TEXT,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('active','suspended','pending')),
  created_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_merchant_key ON merchants(api_key);

-- ── 4. Payment Sessions (Checkout para mercantes externos) ──
CREATE TABLE IF NOT EXISTS payment_sessions (
  id            UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  merchant_id   UUID NOT NULL REFERENCES merchants(id),
  amount        NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency      TEXT NOT NULL DEFAULT 'MXN',
  reference     TEXT NOT NULL,
  description   TEXT,
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','authorized','completed','expired','cancelled')),
  payer_id      TEXT,
  callback_url  TEXT,
  webhook_url   TEXT,
  expires_at    TIMESTAMPTZ NOT NULL,
  completed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_session_merchant ON payment_sessions(merchant_id);

-- ── 5. Withdrawal Requests (Retiros a banco) ──
CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id                UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id           TEXT NOT NULL,
  amount            NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  bank_name         TEXT NOT NULL,
  clabe             TEXT NOT NULL,
  beneficiary_name  TEXT NOT NULL DEFAULT '',
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','processing','paid','rejected')),
  admin_note        TEXT,
  paid_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_withdrawal_user ON withdrawal_requests(user_id);

-- ── 6. ATOMIC RPC: manage_pocket_funds ──
CREATE OR REPLACE FUNCTION public.manage_pocket_funds(
  p_user_id text,
  p_amount numeric,
  p_type text,
  p_concept text DEFAULT ''::text,
  p_ref_type text DEFAULT 'topup'::text,
  p_ref_id text DEFAULT NULL::text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_wallet wallets%ROWTYPE;
  v_new_bal NUMERIC;
  v_txn_id UUID;
BEGIN
  -- Bloqueo pesimista para evitar race conditions
  SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO wallets (user_id, balance, currency, status)
    VALUES (p_user_id, 0, 'MXN', 'active')
    RETURNING * INTO v_wallet;
  END IF;

  IF v_wallet.status = 'frozen' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Wallet congelada');
  END IF;

  IF p_type = 'credit' THEN
    v_new_bal := v_wallet.balance + p_amount;
  ELSIF p_type = 'debit' THEN
    IF v_wallet.balance < p_amount THEN
      RETURN jsonb_build_object('success', false, 'message', 'Saldo insuficiente');
    END IF;
    v_new_bal := v_wallet.balance - p_amount;
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Tipo inválido de operación');
  END IF;

  UPDATE wallets SET balance = v_new_bal, updated_at = now() WHERE id = v_wallet.id;

  INSERT INTO wallet_transactions (wallet_id, type, amount, concept, reference_type, reference_id)
  VALUES (v_wallet.user_id, p_type, p_amount, p_concept, p_ref_type, p_ref_id)
  RETURNING id INTO v_txn_id;

  RETURN jsonb_build_object(
    'success', true,
    'transaction_id', v_txn_id,
    'new_balance', v_new_bal
  );
END;
$$;

-- ── 7. ATOMIC RPC: transfer_pocket_funds (P2P) ──
CREATE OR REPLACE FUNCTION public.transfer_pocket_funds(
  p_sender_id     TEXT,
  p_recipient_id  TEXT,
  p_amount        NUMERIC,
  p_concept       TEXT DEFAULT 'Transferencia P2P'
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_debit  JSONB;
  v_credit JSONB;
BEGIN
  IF p_amount <= 0 THEN
    RETURN jsonb_build_object('success', false, 'message', 'Monto inválido');
  END IF;

  IF p_sender_id = p_recipient_id THEN
    RETURN jsonb_build_object('success', false, 'message', 'No puedes transferirte a ti mismo');
  END IF;

  v_debit := manage_pocket_funds(p_sender_id, p_amount, 'debit', p_concept, 'transfer', p_recipient_id);
  IF NOT (v_debit->>'success')::boolean THEN
    RETURN v_debit;
  END IF;

  v_credit := manage_pocket_funds(p_recipient_id, p_amount, 'credit', p_concept, 'transfer', p_sender_id);
  IF NOT (v_credit->>'success')::boolean THEN
    RETURN v_credit;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Transferencia exitosa',
    'new_balance', (v_debit->>'new_balance')::numeric
  );
END;
$$;

-- ── 8. RLS (Row Level Security) ──
-- Nota: Por diseño, estas tablas solo se acceden vía Service Role desde el servidor en PocketCash.
-- Se habilitan políticas mínimas para auditoría.
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE withdrawal_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service Role Full Access" ON wallets FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service Role Full Access" ON wallet_transactions FOR ALL TO service_role USING (true) WITH CHECK (true);
