-- Nuevo regalo Live: Zorro DJ (video transparente)
-- Precio solicitado: 10 GoCoins.
-- media_url relativo; se resuelve con GIFTS_CDN_BASE si está configurado.

INSERT INTO public.gift_catalog (
  name,
  emoji,
  price_coins,
  sort_order,
  rarity,
  animation_key,
  media_url,
  is_active
)
VALUES (
  'Zorro DJ',
  '🦊',
  10,
  35,
  'common',
  'zorro-dj',
  '/regalos-gopocketlive/zorro-dj.webm',
  true
)
ON CONFLICT (name) DO UPDATE SET
  emoji = EXCLUDED.emoji,
  price_coins = EXCLUDED.price_coins,
  sort_order = EXCLUDED.sort_order,
  rarity = EXCLUDED.rarity,
  animation_key = EXCLUDED.animation_key,
  media_url = EXCLUDED.media_url,
  is_active = true,
  updated_at = now();
