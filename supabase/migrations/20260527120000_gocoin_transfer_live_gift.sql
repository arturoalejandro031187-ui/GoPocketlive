-- Regalos en vivo: cobrar y repartir en GoCoins (gocoin_wallets), no PocketCash.
-- Idempotencia: si ya existe live_gift_events con el mismo transaction_id, devuelve la fila existente sin mover saldo.

CREATE OR REPLACE FUNCTION public.gocoin_transfer_live_gift(
  p_session_id uuid,
  p_sender_id uuid,
  p_streamer_id uuid,
  p_gift_id uuid,
  p_gross bigint,
  p_fee_bps integer,
  p_treasury_user_id uuid,
  p_transaction_id uuid
)
RETURNS TABLE(out_gift_event_id uuid, out_sender_balance bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_host uuid;
  v_catalog_price int;
  v_fee_bps int;
  v_fee bigint;
  v_net bigint;
  r RECORD;
  v_bal bigint;
  v_existing uuid;
  v_event_id uuid;
BEGIN
  IF p_gross IS NULL OR p_gross < 1 THEN
    RAISE EXCEPTION 'INVALID_GROSS' USING ERRCODE = '23514';
  END IF;
  IF p_sender_id = p_streamer_id THEN
    RAISE EXCEPTION 'SELF_GIFT' USING ERRCODE = '23514';
  END IF;

  SELECT ls.host_id INTO v_host
  FROM public.live_sessions ls
  WHERE ls.id = p_session_id;
  IF v_host IS NULL THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND' USING ERRCODE = '23514';
  END IF;
  IF v_host IS DISTINCT FROM p_streamer_id THEN
    RAISE EXCEPTION 'STREAMER_MISMATCH' USING ERRCODE = '23514';
  END IF;

  SELECT gc.price_coins INTO v_catalog_price
  FROM public.gift_catalog gc
  WHERE gc.id = p_gift_id AND gc.is_active = true;
  IF v_catalog_price IS NULL OR v_catalog_price < 1 THEN
    RAISE EXCEPTION 'GIFT_INVALID' USING ERRCODE = '23514';
  END IF;
  IF v_catalog_price::bigint <> p_gross THEN
    RAISE EXCEPTION 'GIFT_PRICE_MISMATCH' USING ERRCODE = '23514';
  END IF;

  v_fee_bps := LEAST(5000, GREATEST(0, COALESCE(p_fee_bps, 0)));
  v_fee := (p_gross * v_fee_bps) / 10000;
  v_net := p_gross - v_fee;
  IF v_net < 0 THEN
    RAISE EXCEPTION 'INVALID_SPLIT' USING ERRCODE = '23514';
  END IF;
  IF v_fee > 0 AND p_treasury_user_id IS NULL THEN
    RAISE EXCEPTION 'TREASURY_REQUIRED' USING ERRCODE = '23514';
  END IF;

  SELECT lge.id INTO v_existing
  FROM public.live_gift_events lge
  WHERE lge.transaction_id IS NOT NULL
    AND lge.transaction_id = p_transaction_id
  LIMIT 1;
  IF FOUND THEN
    SELECT balance INTO v_bal FROM public.gocoin_wallets WHERE user_id = p_sender_id;
    out_gift_event_id := v_existing;
    out_sender_balance := COALESCE(v_bal, 0);
    RETURN NEXT;
    RETURN;
  END IF;

  FOR r IN
    SELECT DISTINCT z.uid
    FROM (
      SELECT p_sender_id AS uid
      UNION ALL SELECT p_streamer_id
      UNION ALL SELECT CASE WHEN v_fee > 0 THEN p_treasury_user_id END
    ) z
    WHERE z.uid IS NOT NULL
    ORDER BY z.uid
  LOOP
    INSERT INTO public.gocoin_wallets (user_id, balance)
    VALUES (r.uid, 0)
    ON CONFLICT (user_id) DO NOTHING;
    PERFORM 1 FROM public.gocoin_wallets WHERE user_id = r.uid FOR UPDATE;
  END LOOP;

  SELECT balance INTO v_bal FROM public.gocoin_wallets WHERE user_id = p_sender_id;
  IF COALESCE(v_bal, 0) < p_gross THEN
    RAISE EXCEPTION 'INSUFFICIENT_GOCOINS' USING ERRCODE = '23514';
  END IF;

  UPDATE public.gocoin_wallets
  SET balance = balance - p_gross, updated_at = now()
  WHERE user_id = p_sender_id;

  UPDATE public.gocoin_wallets
  SET balance = balance + v_net, updated_at = now()
  WHERE user_id = p_streamer_id;

  IF v_fee > 0 THEN
    UPDATE public.gocoin_wallets
    SET balance = balance + v_fee, updated_at = now()
    WHERE user_id = p_treasury_user_id;
  END IF;

  INSERT INTO public.live_gift_events (
    session_id,
    sender_id,
    streamer_id,
    gift_id,
    coins,
    transaction_id,
    status
  ) VALUES (
    p_session_id,
    p_sender_id,
    p_streamer_id,
    p_gift_id,
    p_gross::int,
    p_transaction_id,
    'ok'
  )
  RETURNING id INTO v_event_id;

  SELECT balance INTO v_bal FROM public.gocoin_wallets WHERE user_id = p_sender_id;

  out_gift_event_id := v_event_id;
  out_sender_balance := COALESCE(v_bal, 0);
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.gocoin_transfer_live_gift(
  uuid, uuid, uuid, uuid, bigint, integer, uuid, uuid
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gocoin_transfer_live_gift(
  uuid, uuid, uuid, uuid, bigint, integer, uuid, uuid
) TO service_role;

NOTIFY pgrst, 'reload schema';
