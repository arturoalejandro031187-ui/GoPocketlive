-- ══════════════════════════════════════════════════
-- BOOTSTRAP DE LA BÓVEDA (LEDGER) PARA POCKETCASH
-- Proyecto: xrvdhczenmpkypolcrwq (PocketCash Standalone)
-- ══════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabla de Wallets (Saldos)
CREATE TABLE IF NOT EXISTS wallets (
  id          UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     TEXT NOT NULL UNIQUE, -- Alineado al UUID del Auth Project
  balance     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  currency    TEXT NOT NULL DEFAULT 'MXN',
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','frozen','closed')),
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id);

-- 2. Tabla de Transacciones (Libro Mayor)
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

-- 3. Función Atómica: manage_pocket_funds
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
      RETURN jsonb_build_object('success', false, 'message', 'Saldo insuficiente');
    END IF;
    v_new_bal := v_wallet.balance - p_amount;
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Tipo inválido de cargo');
  END IF;

  UPDATE wallets SET balance = v_new_bal, updated_at = now() WHERE id = v_wallet.id;

  INSERT INTO wallet_transactions (wallet_id, type, amount, concept, reference_type, reference_id)
  VALUES (
    v_wallet.user_id, -- Usar el mismo user_id para referenciar (denormalizado pero funcional)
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
