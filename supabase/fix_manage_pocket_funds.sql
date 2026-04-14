-- ═════════════════════════════════════════════════
-- CORRECCIÓN DEL RPC DE FONDOS (manage_pocket_funds)
-- EJECUTAR EN EL SUPABASE PRINCIPAL (GOPOCKET AUTH/POCKETCASH)
-- ═════════════════════════════════════════════════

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
  -- 1. Buscar la wallet mapeando el tipo correctamente para Postgres (UUID)
  SELECT * INTO v_wallet FROM wallets WHERE user_id::text = p_user_id FOR UPDATE;

  -- 2. Crear si no existe
  IF NOT FOUND THEN
    INSERT INTO wallets (user_id, balance, currency, status)
    VALUES (p_user_id::uuid, 0, 'MXN', 'active')
    RETURNING * INTO v_wallet;
  END IF;

  -- 3. Validar estado de la cuenta
  IF v_wallet.status = 'frozen' THEN
    RETURN jsonb_build_object('success', false, 'message', 'Wallet congelada');
  END IF;

  -- 4. Computar balance (Manejar el concepto "Error en transacción" reportando el real)
  IF p_type = 'credit' THEN
    v_new_bal := v_wallet.balance + p_amount;
  ELSIF p_type = 'debit' THEN
    IF v_wallet.balance < p_amount THEN
      -- Este es el error nativo, no lanzar PostgresException aquí
      RETURN jsonb_build_object('success', false, 'message', 'Saldo insuficiente para este regalo');
    END IF;
    v_new_bal := v_wallet.balance - p_amount;
  ELSE
    RETURN jsonb_build_object('success', false, 'message', 'Tipo inválido de cargo');
  END IF;

  -- 5. Actualizar el saldo
  UPDATE wallets SET balance = v_new_bal, updated_at = now() WHERE id = v_wallet.id;

  -- 6. Insertar la transacción con CASTEO explícito para respetar tablas ENUM
  INSERT INTO wallet_transactions (wallet_id, type, amount, concept, reference_type, reference_id)
  VALUES (
    v_wallet.id,
    -- CASTEO INYECTADO AQUÍ (Soluciona el error fatal de ENUM)
    p_type::transaction_type, 
    p_amount, 
    p_concept, 
    p_ref_type::reference_type, 
    p_ref_id
  )
  RETURNING id INTO v_txn_id;

  -- 7. Éxito
  RETURN jsonb_build_object(
    'success', true,
    'transaction_id', v_txn_id,
    'new_balance', v_new_bal
  );
END;
$$;
