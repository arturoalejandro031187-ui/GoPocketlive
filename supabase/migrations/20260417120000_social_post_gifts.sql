-- Regalos en publicaciones sociales (PocketCash + comisión configurable)

ALTER TABLE public.gift_catalog
  ADD COLUMN IF NOT EXISTS media_url TEXT;

COMMENT ON COLUMN public.gift_catalog.media_url IS 'URL o ruta pública (p. ej. /regalos/foo.gif) para animación del regalo en posts';

CREATE TABLE IF NOT EXISTS public.social_post_gifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  gift_id UUID REFERENCES public.gift_catalog(id) ON DELETE SET NULL,
  gift_name TEXT NOT NULL,
  gift_emoji TEXT NOT NULL DEFAULT '🎁',
  animation_url TEXT,
  gross_coins INT NOT NULL CHECK (gross_coins > 0),
  platform_fee_coins INT NOT NULL DEFAULT 0 CHECK (platform_fee_coins >= 0),
  fee_iva_coins INT NOT NULL DEFAULT 0 CHECK (fee_iva_coins >= 0),
  recipient_net_coins INT NOT NULL CHECK (recipient_net_coins >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (recipient_net_coins + platform_fee_coins + fee_iva_coins = gross_coins),
  CHECK (recipient_net_coins >= 0)
);

CREATE INDEX IF NOT EXISTS social_post_gifts_post_id_idx ON public.social_post_gifts(post_id DESC);
CREATE INDEX IF NOT EXISTS social_post_gifts_post_sender_idx ON public.social_post_gifts(post_id, sender_id);

COMMENT ON TABLE public.social_post_gifts IS 'Regalos enviados a autores de posts; montos solo servidor/API admin';

ALTER TABLE public.social_post_gifts ENABLE ROW LEVEL SECURITY;

-- Sin políticas: solo service_role (API servidor) accede; evita filtrar montos vía cliente anónimo.

INSERT INTO public.platform_settings (key, value, updated_at)
VALUES
  ('post_gift_fee_bps', jsonb_build_object('bps', 1300), now()),
  ('post_gift_iva_on_fee_bps', jsonb_build_object('bps', 1600), now())
ON CONFLICT (key) DO NOTHING;
