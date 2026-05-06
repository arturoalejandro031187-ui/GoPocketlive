-- Alinea esquema de social_posts entre entornos (evita 500 en feed por columna ausente)
ALTER TABLE IF EXISTS public.social_posts
ADD COLUMN IF NOT EXISTS fake_reactions integer NOT NULL DEFAULT 0;
