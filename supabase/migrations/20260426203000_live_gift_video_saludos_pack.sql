-- Regalos Live (video saludos) agregados por monto solicitado.
-- Archivos en public/regalos-gopocketlive/*.webm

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
VALUES
  ('Estrella intelectual', '⭐', 10, 36, 'common', 'estrella-intelectual', '/regalos-gopocketlive/estrella-intelectual.webm', true),
  ('AjoloteGamer', '🦎', 20, 37, 'common', 'ajolote-gamer', '/regalos-gopocketlive/ajolote-gamer.webm', true),
  ('Robot bailarín', '🤖', 25, 38, 'common', 'robot-bailarin', '/regalos-gopocketlive/robot-bailarin.webm', true),
  ('King Leon', '🦁', 30, 39, 'common', 'king-leon', '/regalos-gopocketlive/king-leon.webm', true),
  ('Unicornio estelar', '🦄', 35, 40, 'common', 'unicornio-estelar', '/regalos-gopocketlive/unicornio-estelar.webm', true)
ON CONFLICT (name) DO UPDATE SET
  emoji = EXCLUDED.emoji,
  price_coins = EXCLUDED.price_coins,
  sort_order = EXCLUDED.sort_order,
  rarity = EXCLUDED.rarity,
  animation_key = EXCLUDED.animation_key,
  media_url = EXCLUDED.media_url,
  is_active = true,
  updated_at = now();
