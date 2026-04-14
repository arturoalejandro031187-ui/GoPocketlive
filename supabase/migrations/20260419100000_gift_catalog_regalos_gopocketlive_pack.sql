-- Pack "REGALOS GOPOCKETLIVE": precios = valor en el título del archivo ($ = coins).
-- media_url como ruta /regalos-gopocketlive/...: en Vercel define GIFTS_CDN_BASE (URL pública R2/CDN)
-- para servir esos archivos desde Cloudflare más rápido; o pon URL https completa en media_url.

-- Catálogo emoji antiguo (Rosa, Globo, …): ocultar en UI; no borrar (puede haber FK históricas).
UPDATE public.gift_catalog
SET is_active = false, updated_at = now()
WHERE name IN (
  'Rosa', 'Estrella', 'Helado', 'Paleta', 'Rayo', 'Globo', 'Fuego', 'Espada',
  'Diamante', 'Corona', 'Cohete', 'Castillo', 'León'
);

-- 13 regalos oficiales (nombre mostrado, precio en coins según archivo).
INSERT INTO public.gift_catalog (name, emoji, price_coins, sort_order, rarity, animation_key, media_url, is_active)
VALUES
  ('Estrella astral', '⭐', 1, 10, 'common', 'estrella-astral', '/regalos-gopocketlive/estrella-astral.png', true),
  ('Corona del aura', '👑', 5, 20, 'common', 'corona-aura', '/regalos-gopocketlive/corona-aura.png', true),
  ('Semental de nebulosa', '🦄', 10, 30, 'common', 'semental-nebulosa', '/regalos-gopocketlive/semental-nebulosa.png', true),
  ('Lámpara de emojis', '🪔', 15, 40, 'common', 'lampara-emojis', '/regalos-gopocketlive/lampara-emojis.png', true),
  ('Cactus de fiesta', '🌵', 20, 50, 'common', 'cactus-fiesta', '/regalos-gopocketlive/cactus-fiesta.png', true),
  ('Micrófono musical', '🎤', 25, 60, 'rare', 'microfono-musical', '/regalos-gopocketlive/microfono-musical.png', true),
  ('Caldero del hype infinito', '🫧', 50, 70, 'rare', 'caldero-hype-infinito', '/regalos-gopocketlive/caldero-hype-infinito.png', true),
  ('Visión cósmica', '👁️', 100, 80, 'epic', 'vision-cosmica', '/regalos-gopocketlive/vision-cosmica.png', true),
  ('Huevo de dragón luminoso', '🥚', 500, 90, 'epic', 'huevo-dragon-luminoso', '/regalos-gopocketlive/huevo-dragon-luminoso.png', true),
  ('Té de boba centelleante', '🧋', 1000, 100, 'legendary', 'te-boba-centellante', '/regalos-gopocketlive/te-boba-centellante.png', true),
  ('Lanzamiento estelar', '🚀', 3000, 110, 'legendary', 'lanzamiento-estelar', '/regalos-gopocketlive/lanzamiento-estelar.png', true),
  ('Corazón de alas de luz', '💗', 5000, 120, 'legendary', 'corazon-alas-luz', '/regalos-gopocketlive/corazon-alas-luz.png', true),
  ('Piedra astral', '💠', 7500, 130, 'mythic', 'piedra-astral', '/regalos-gopocketlive/piedra-astral.png', true)
ON CONFLICT (name) DO UPDATE SET
  emoji = excluded.emoji,
  price_coins = excluded.price_coins,
  sort_order = excluded.sort_order,
  rarity = excluded.rarity,
  animation_key = excluded.animation_key,
  media_url = excluded.media_url,
  is_active = excluded.is_active,
  updated_at = now();

-- Renombra al copiar desde Descargas/REGALOS GOPOCKETLIVE → public/regalos-gopocketlive/:
--   ESTRELLA ASTRAL $1.00        → estrella-astral.png
--   CORONA DE AURA $5.00         → corona-aura.png
--   SEMENTAL DE NEBULOSA $10.00  → semental-nebulosa.png
--   LAMPARA DE EMOJIS $15.00     → lampara-emojis.png
--   CAPTUS DE FIESTA $20.00      → cactus-fiesta.png
--   MICROFONO MUSICAL $25.00    → microfono-musical.png
--   CALDERO DE HYPIE INFINITO $50.00 → caldero-hype-infinito.png
--   VISION COSMICA PNG $100     → vision-cosmica.png
--   HUEVO DE DRAGON LUMINOSO $500 → huevo-dragon-luminoso.png
--   TE DE BOBA CENTELLANTE $1000 → te-boba-centellante.png
--   LANZAMIENTO ESTELAR $3000   → lanzamiento-estelar.png
--   CORAZON DE ALAS DE LUZ $5000 → corazon-alas-luz.png
--   PIEDRA ASTRAL $7500         → piedra-astral.png
-- Si usas .gif o .webp, cambia la extensión en media_url con un UPDATE manual o edita esta migración antes de aplicar.
