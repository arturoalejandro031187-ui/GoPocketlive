-- ============================================================
-- Tabla de compras de packs de emojis por usuario
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_owned_emoji_packs (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    pack_id     text NOT NULL,
    purchased_at timestamptz NOT NULL DEFAULT now()
);

-- Índice único: un usuario solo puede tener un pack una vez
CREATE UNIQUE INDEX IF NOT EXISTS user_owned_emoji_packs_user_pack_uq
    ON public.user_owned_emoji_packs (user_id, pack_id);

-- RLS
ALTER TABLE public.user_owned_emoji_packs ENABLE ROW LEVEL SECURITY;

-- Solo el propio usuario puede ver sus packs
CREATE POLICY "user sees own emoji packs"
    ON public.user_owned_emoji_packs
    FOR SELECT
    USING (auth.uid() = user_id);

-- Solo el propio usuario puede insertar (la API usa service role, por eso no restringe INSERT por RLS)
-- Service role bypass RLS en inserts
