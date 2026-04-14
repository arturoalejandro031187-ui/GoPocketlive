-- Monedero interno GoCoins + unidad de valor en regalos de post (separa MXN catálogo vs GoCoins).

CREATE TABLE IF NOT EXISTS public.gocoin_wallets (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance bigint NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gocoin_wallets_updated_at_idx ON public.gocoin_wallets(updated_at DESC);

COMMENT ON TABLE public.gocoin_wallets IS 'Saldo GoCoins (compra con PocketCash y donaciones entre usuarios en posts).';

ALTER TABLE public.gocoin_wallets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.social_post_gifts
  ADD COLUMN IF NOT EXISTS value_unit text NOT NULL DEFAULT 'pocket_mxn';

UPDATE public.social_post_gifts SET value_unit = 'pocket_mxn' WHERE value_unit IS NULL OR value_unit = '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'social_post_gifts_value_unit_check'
  ) THEN
    ALTER TABLE public.social_post_gifts
      ADD CONSTRAINT social_post_gifts_value_unit_check
      CHECK (value_unit IN ('pocket_mxn', 'gocoin'));
  END IF;
END $$;

COMMENT ON COLUMN public.social_post_gifts.value_unit IS 'pocket_mxn: regalo de catálogo (MXN en gross_coins); gocoin: donación en GoCoins enteros.';

-- Delta atómico (service_role desde API). p_delta negativo exige saldo suficiente.
CREATE OR REPLACE FUNCTION public.gocoin_apply_delta(p_user_id uuid, p_delta bigint)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cur bigint;
  newb bigint;
BEGIN
  IF p_delta = 0 THEN
    SELECT balance INTO cur FROM public.gocoin_wallets WHERE user_id = p_user_id;
    RETURN COALESCE(cur, 0);
  END IF;

  INSERT INTO public.gocoin_wallets (user_id, balance)
  VALUES (p_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance INTO cur FROM public.gocoin_wallets WHERE user_id = p_user_id FOR UPDATE;
  cur := COALESCE(cur, 0);
  newb := cur + p_delta;
  IF newb < 0 THEN
    RAISE EXCEPTION 'INSUFFICIENT_GOCOINS' USING ERRCODE = '23514';
  END IF;

  UPDATE public.gocoin_wallets
  SET balance = newb, updated_at = now()
  WHERE user_id = p_user_id;

  RETURN newb;
END;
$$;

REVOKE ALL ON FUNCTION public.gocoin_apply_delta(uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gocoin_apply_delta(uuid, bigint) TO service_role;

-- Transferencia atómica: descuenta remitente, acredita autor del post, inserta fila de regalo (sin comisión en origen).
CREATE OR REPLACE FUNCTION public.gocoin_transfer_post_gift(
  p_post_id uuid,
  p_sender_id uuid,
  p_recipient_id uuid,
  p_amount bigint
)
RETURNS TABLE(out_gift_row_id uuid, out_sender_balance bigint, out_created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_post_owner uuid;
  v_first uuid;
  v_second uuid;
  v_bal bigint;
  v_gift_id uuid;
  v_created timestamptz;
BEGIN
  IF p_amount IS NULL OR p_amount < 1 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT' USING ERRCODE = '23514';
  END IF;
  IF p_sender_id = p_recipient_id THEN
    RAISE EXCEPTION 'SELF_GIFT' USING ERRCODE = '23514';
  END IF;

  SELECT sp.user_id INTO v_post_owner FROM public.social_posts sp WHERE sp.id = p_post_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'POST_NOT_FOUND' USING ERRCODE = '23514';
  END IF;
  IF v_post_owner IS DISTINCT FROM p_recipient_id THEN
    RAISE EXCEPTION 'RECIPIENT_MISMATCH' USING ERRCODE = '23514';
  END IF;

  IF p_sender_id < p_recipient_id THEN
    v_first := p_sender_id;
    v_second := p_recipient_id;
  ELSE
    v_first := p_recipient_id;
    v_second := p_sender_id;
  END IF;

  INSERT INTO public.gocoin_wallets (user_id, balance) VALUES (v_first, 0) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.gocoin_wallets (user_id, balance) VALUES (v_second, 0) ON CONFLICT (user_id) DO NOTHING;

  PERFORM 1 FROM public.gocoin_wallets WHERE user_id = v_first FOR UPDATE;
  PERFORM 1 FROM public.gocoin_wallets WHERE user_id = v_second FOR UPDATE;

  SELECT balance INTO v_bal FROM public.gocoin_wallets WHERE user_id = p_sender_id;
  IF COALESCE(v_bal, 0) < p_amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_GOCOINS' USING ERRCODE = '23514';
  END IF;

  UPDATE public.gocoin_wallets
  SET balance = balance - p_amount, updated_at = now()
  WHERE user_id = p_sender_id;

  UPDATE public.gocoin_wallets
  SET balance = balance + p_amount, updated_at = now()
  WHERE user_id = p_recipient_id;

  INSERT INTO public.social_post_gifts (
    post_id,
    sender_id,
    recipient_id,
    gift_id,
    gift_name,
    gift_emoji,
    animation_url,
    gross_coins,
    platform_fee_coins,
    fee_iva_coins,
    recipient_net_coins,
    value_unit
  ) VALUES (
    p_post_id,
    p_sender_id,
    p_recipient_id,
    NULL,
    'GoCoins',
    '🪙',
    NULL,
    p_amount::numeric,
    0::numeric,
    0::numeric,
    p_amount::numeric,
    'gocoin'
  )
  RETURNING id, created_at INTO v_gift_id, v_created;

  SELECT balance INTO v_bal FROM public.gocoin_wallets WHERE user_id = p_sender_id;

  out_gift_row_id := v_gift_id;
  out_sender_balance := COALESCE(v_bal, 0);
  out_created_at := v_created;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.gocoin_transfer_post_gift(uuid, uuid, uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gocoin_transfer_post_gift(uuid, uuid, uuid, bigint) TO service_role;
