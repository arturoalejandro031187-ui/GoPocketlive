-- Regalos GoCoins desde el canal de vídeos sin publicación en el muro (vinculados a user_video_files).

ALTER TABLE public.social_post_gifts
  ADD COLUMN IF NOT EXISTS video_file_id uuid REFERENCES public.user_video_files(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.social_post_gifts.video_file_id IS 'Donación GoCoins desde /canal: vídeo de almacén; mutuamente excluyente con post_id.';

ALTER TABLE public.social_post_gifts
  ALTER COLUMN post_id DROP NOT NULL;

ALTER TABLE public.social_post_gifts
  DROP CONSTRAINT IF EXISTS social_post_gifts_post_or_video_chk;

ALTER TABLE public.social_post_gifts
  ADD CONSTRAINT social_post_gifts_post_or_video_chk CHECK (
    (post_id IS NOT NULL AND video_file_id IS NULL)
    OR (post_id IS NULL AND video_file_id IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS social_post_gifts_video_file_id_idx
  ON public.social_post_gifts (video_file_id DESC)
  WHERE video_file_id IS NOT NULL;

-- Transferencia atómica: mismo esquema que gocoin_transfer_post_gift pero anclada al archivo de vídeo del canal.
CREATE OR REPLACE FUNCTION public.gocoin_transfer_channel_video_gift(
  p_video_file_id uuid,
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
  v_owner uuid;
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

  SELECT uvf.user_id INTO v_owner
  FROM public.user_video_files uvf
  WHERE uvf.id = p_video_file_id;

  IF NOT FOUND OR v_owner IS NULL THEN
    RAISE EXCEPTION 'VIDEO_FILE_NOT_FOUND' USING ERRCODE = '23514';
  END IF;
  IF v_owner IS DISTINCT FROM p_recipient_id THEN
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
    video_file_id,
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
    NULL,
    p_video_file_id,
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

REVOKE ALL ON FUNCTION public.gocoin_transfer_channel_video_gift(uuid, uuid, uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gocoin_transfer_channel_video_gift(uuid, uuid, uuid, bigint) TO service_role;
