-- ================================================
-- PocketCash Standalone Database Schema (Mundo C)
-- Fully agnostic independent ledger
-- ================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── Wallets ──
CREATE TABLE wallets (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     TEXT NOT NULL UNIQUE,
  balance     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  currency    TEXT NOT NULL DEFAULT 'MXN',
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed')),
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_wallets_user ON wallets(user_id);

-- ── Wallet Transactions (Ledger) ──
CREATE TABLE wallet_transactions (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  wallet_id       TEXT NOT NULL,
  type            TEXT NOT NULL CHECK (type IN ('credit','debit')),
  amount          NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  concept         TEXT NOT NULL DEFAULT '',
  reference_type  TEXT NOT NULL DEFAULT 'topup',
  reference_id    TEXT,
  created_at      TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_txn_wallet  ON wallet_transactions(wallet_id);
CREATE INDEX idx_txn_ref     ON wallet_transactions(reference_type, reference_id);

-- ── Merchants (External stores that accept PocketCash) ──
CREATE TABLE merchants (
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
CREATE INDEX idx_merchant_key ON merchants(api_key);

-- ── Payment Sessions (Checkout flow for merchants) ──
CREATE TABLE payment_sessions (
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
CREATE INDEX idx_session_merchant ON payment_sessions(merchant_id);
CREATE INDEX idx_session_status   ON payment_sessions(status);

-- ── Withdrawal Requests ──
CREATE TABLE withdrawal_requests (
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
CREATE INDEX idx_withdrawal_user   ON withdrawal_requests(user_id);
CREATE INDEX idx_withdrawal_status ON withdrawal_requests(status);


-- ══════════════════════════════════════════════════
-- ATOMIC RPC: manage_pocket_funds (Perfected for clean DB)
-- ══════════════════════════════════════════════════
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
      RETURN jsonb_build_object('success', false, 'message', 'Saldo insuficiente para este regalo');
    END IF;
    v_new_bal := v_wallet.balance - p_amount;
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Tipo inválido de cargo');
  END IF;

  UPDATE wallets SET balance = v_new_bal, updated_at = now() WHERE id = v_wallet.id;

  INSERT INTO wallet_transactions (wallet_id, type, amount, concept, reference_type, reference_id)
  VALUES (
    v_wallet.id::text,
    p_type, 
    p_amount, 
    p_concept, 
    p_ref_type, 
    p_ref_id
  )
  RETURNING id INTO v_txn_id;

  RETURN jsonb_build_object(
    'success', true,
    'transaction_id', v_txn_id,
    'new_balance', v_new_bal
  );
END;
$$;

-- ══════════════════════════════════════════════════
-- ATOMIC RPC: transfer_pocket_funds
-- ══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION transfer_pocket_funds(
  p_sender_id     TEXT,
  p_recipient_id  TEXT,
  p_amount        NUMERIC,
  p_concept       TEXT DEFAULT 'Transferencia P2P'
)
RETURNS JSONB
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
