-- Comentarios con solo sticker/foto: body puede ser NULL si hay image_url.
-- El esquema inicial (20260409_social_schema) tenía:
--   body TEXT NOT NULL CHECK (char_length(body) > 0)

ALTER TABLE public.social_comments
    ADD COLUMN IF NOT EXISTS image_url text;

-- Quitar CHECKs existentes en la tabla que mencionen body (nombre autogenerado variable).
DO $$
DECLARE
    r record;
BEGIN
    FOR r IN (
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE n.nspname = 'public'
          AND t.relname = 'social_comments'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) LIKE '%body%'
    ) LOOP
        EXECUTE format('ALTER TABLE public.social_comments DROP CONSTRAINT IF EXISTS %I', r.conname);
    END LOOP;
END $$;

ALTER TABLE public.social_comments
    ALTER COLUMN body DROP NOT NULL;

ALTER TABLE public.social_comments
    DROP CONSTRAINT IF EXISTS social_comments_body_or_image_chk;

ALTER TABLE public.social_comments
    ADD CONSTRAINT social_comments_body_or_image_chk CHECK (
        (body IS NOT NULL AND btrim(body) <> '')
        OR (image_url IS NOT NULL AND btrim(image_url) <> '')
    );
