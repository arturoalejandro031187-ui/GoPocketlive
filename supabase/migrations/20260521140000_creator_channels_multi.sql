-- Hasta 6 canales por creador; feed/suscripción/seguimiento/R2 por canal.

-- ── 1) Tabla principal ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.creator_channels (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    slug text NOT NULL,
    display_name text,
    avatar_url text,
    cover_url text,
    cover_focal_x numeric(4,3) NOT NULL DEFAULT 0.5,
    cover_focal_y numeric(4,3) NOT NULL DEFAULT 0.5,
    subscription_mode text NOT NULL DEFAULT 'none',
    canal_subscription_benefits text,
    canal_subscription_price_daily numeric,
    canal_subscription_price_weekly numeric,
    canal_subscription_price_monthly numeric,
    canal_subscription_price_six_months numeric,
    is_default boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT creator_channels_slug_len CHECK (char_length(slug) >= 2 AND char_length(slug) <= 80),
    CONSTRAINT creator_channels_subscription_mode_check CHECK (
        subscription_mode IN ('none', 'profile_only', 'canal_only', 'unified', 'separate')
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS creator_channels_slug_lower_uq ON public.creator_channels (lower(slug));

CREATE UNIQUE INDEX IF NOT EXISTS creator_channels_one_default_per_owner
    ON public.creator_channels (owner_id)
    WHERE is_default = true;

CREATE INDEX IF NOT EXISTS creator_channels_owner_idx ON public.creator_channels (owner_id, created_at);

COMMENT ON TABLE public.creator_channels IS 'Canales de vídeo/social (máx. 6 por owner).';

-- Máximo 6 canales por usuario
CREATE OR REPLACE FUNCTION public.creator_channels_enforce_max_six()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    n int;
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT count(*) INTO n FROM public.creator_channels WHERE owner_id = NEW.owner_id;
        IF n >= 6 THEN
            RAISE EXCEPTION 'Máximo 6 canales por cuenta';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_creator_channels_max_six ON public.creator_channels;
CREATE TRIGGER tr_creator_channels_max_six
    BEFORE INSERT OR UPDATE ON public.creator_channels
    FOR EACH ROW EXECUTE FUNCTION public.creator_channels_enforce_max_six();

-- ── 2) Seguidores por canal ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.channel_follows (
    follower_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    channel_id uuid NOT NULL REFERENCES public.creator_channels (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, channel_id)
);

CREATE INDEX IF NOT EXISTS channel_follows_channel_idx ON public.channel_follows (channel_id);

ALTER TABLE public.channel_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "channel_follows_select_all" ON public.channel_follows;
CREATE POLICY "channel_follows_select_all"
    ON public.channel_follows FOR SELECT USING (true);

DROP POLICY IF EXISTS "channel_follows_insert_own" ON public.channel_follows;
CREATE POLICY "channel_follows_insert_own"
    ON public.channel_follows FOR INSERT
    WITH CHECK (auth.uid() = follower_id);

DROP POLICY IF EXISTS "channel_follows_delete_own" ON public.channel_follows;
CREATE POLICY "channel_follows_delete_own"
    ON public.channel_follows FOR DELETE
    USING (auth.uid() = follower_id);

-- ── 3) Backfill: un canal por perfil ───────────────────────────────────────
INSERT INTO public.creator_channels (
    owner_id,
    slug,
    display_name,
    avatar_url,
    cover_url,
    cover_focal_x,
    cover_focal_y,
    subscription_mode,
    canal_subscription_benefits,
    canal_subscription_price_daily,
    canal_subscription_price_weekly,
    canal_subscription_price_monthly,
    canal_subscription_price_six_months,
    is_default
)
SELECT
    p.id,
    lower(
        regexp_replace(
            left(
                coalesce(
                    nullif(trim(lower(regexp_replace(coalesce(p.nickname, ''), '[^a-z0-9]+', '-', 'gi'))), ''),
                    'canal'
                ) || '-' || replace(substring(p.id::text from 1 for 8), '-', ''),
                63
            ),
            '-+',
            '-',
            'g'
        )
    ),
    COALESCE(nullif(trim(p.canal_name), ''), nullif(trim(p.nickname), ''), 'Mi canal'),
    p.canal_avatar_url,
    p.canal_cover_url,
    COALESCE(p.canal_cover_focal_x, 0.5)::numeric,
    COALESCE(p.canal_cover_focal_y, 0.5)::numeric,
    COALESCE(nullif(trim(p.subscription_mode), ''), 'none'),
    p.canal_subscription_benefits,
    p.canal_subscription_price_daily,
    p.canal_subscription_price_weekly,
    p.canal_subscription_price_monthly,
    p.canal_subscription_price_six_months,
    true
FROM public.profiles p
WHERE NOT EXISTS (SELECT 1 FROM public.creator_channels c WHERE c.owner_id = p.id);

-- Asegurar slug único si hubo colisión (raro)
DO $$
DECLARE
    r RECORD;
    base text;
    suf text;
    tries int;
BEGIN
    FOR r IN
        SELECT id, slug, owner_id FROM public.creator_channels c1
        WHERE EXISTS (
            SELECT 1 FROM public.creator_channels c2
            WHERE lower(c2.slug) = lower(c1.slug) AND c2.id <> c1.id
        )
    LOOP
        base := left(r.slug, 40);
        tries := 0;
        LOOP
            suf := substr(md5(random()::text), 1, 6);
            EXIT WHEN NOT EXISTS (
                SELECT 1 FROM public.creator_channels WHERE lower(slug) = lower(base || '-' || suf)
            );
            tries := tries + 1;
            EXIT WHEN tries > 30;
        END LOOP;
        UPDATE public.creator_channels SET slug = base || '-' || suf WHERE id = r.id;
    END LOOP;
END $$;

-- ── 4) FKs en tablas existentes ────────────────────────────────────────────
ALTER TABLE public.user_video_files
    ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES public.creator_channels (id) ON DELETE RESTRICT;

UPDATE public.user_video_files f
SET channel_id = c.id
FROM public.creator_channels c
WHERE c.owner_id = f.user_id AND c.is_default = true AND f.channel_id IS NULL;

ALTER TABLE public.social_posts
    ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES public.creator_channels (id) ON DELETE SET NULL;

UPDATE public.social_posts p
SET channel_id = c.id
FROM public.creator_channels c
WHERE c.owner_id = p.user_id AND c.is_default = true AND p.channel_id IS NULL AND p.user_id IS NOT NULL;

-- Chat en vivo del canal
ALTER TABLE public.canal_chat_messages
    ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES public.creator_channels (id) ON DELETE CASCADE;

UPDATE public.canal_chat_messages m
SET channel_id = c.id
FROM public.creator_channels c
WHERE c.owner_id = m.channel_owner_id AND c.is_default = true AND m.channel_id IS NULL;

-- Suscripciones de pago al canal
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'canal_subscriptions'
    ) THEN
        ALTER TABLE public.canal_subscriptions
            ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES public.creator_channels (id) ON DELETE CASCADE;
        UPDATE public.canal_subscriptions s
        SET channel_id = c.id
        FROM public.creator_channels c
        WHERE c.owner_id = s.channel_owner_id AND c.is_default = true AND s.channel_id IS NULL;
    END IF;
END $$;

-- Seguidores: copiar follow de usuario → canal por defecto
INSERT INTO public.channel_follows (follower_id, channel_id)
SELECT sf.follower_id, c.id
FROM public.social_follows sf
JOIN public.creator_channels c ON c.owner_id = sf.following_id AND c.is_default = true
ON CONFLICT DO NOTHING;

-- NOT NULL user_video_files.channel_id (tras backfill)
ALTER TABLE public.user_video_files
    ALTER COLUMN channel_id SET NOT NULL;

-- NOT NULL canal_chat (si quedó algún huérfano, asignar default)
UPDATE public.canal_chat_messages m
SET channel_id = c.id
FROM public.creator_channels c
WHERE c.owner_id = m.channel_owner_id AND m.channel_id IS NULL;

ALTER TABLE public.canal_chat_messages
    ALTER COLUMN channel_id SET NOT NULL;

-- ── 5) RPC storage_video_complete_upload con prefijo por canal ─────────────
DROP FUNCTION IF EXISTS public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text, text, uuid);

CREATE OR REPLACE FUNCTION public.storage_video_complete_upload(
    p_user_id uuid,
    p_key text,
    p_bytes bigint,
    p_title text,
    p_public_url text,
    p_content_type text,
    p_description text DEFAULT NULL,
    p_thumbnail_url text DEFAULT NULL,
    p_thumbnail_r2_key text DEFAULT NULL,
    p_visibility text DEFAULT 'public',
    p_channel_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_quota bigint;
    v_used bigint;
    v_id uuid;
    v_prefix_legacy text := 'user-videos/' || p_user_id::text || '/';
    v_prefix_scoped text;
    v_channel uuid;
    v_desc text := NULLIF(trim(COALESCE(p_description, '')), '');
    v_thumb_url text := NULLIF(trim(COALESCE(p_thumbnail_url, '')), '');
    v_thumb_key text := NULLIF(trim(COALESCE(p_thumbnail_r2_key, '')), '');
    v_vis text := lower(trim(COALESCE(p_visibility, 'public')));
BEGIN
    IF p_key IS NULL OR p_bytes IS NULL OR p_bytes <= 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
    END IF;

    IF v_vis NOT IN ('public', 'subscribers', 'private') THEN
        v_vis := 'public';
    END IF;

    IF p_channel_id IS NOT NULL THEN
        SELECT c.id INTO v_channel
        FROM public.creator_channels c
        WHERE c.id = p_channel_id AND c.owner_id = p_user_id;
        IF v_channel IS NULL THEN
            RETURN jsonb_build_object('ok', false, 'error', 'invalid_channel');
        END IF;
        v_prefix_scoped := 'user-videos/' || p_user_id::text || '/' || v_channel::text || '/';
        IF position(v_prefix_scoped in p_key) <> 1 THEN
            RETURN jsonb_build_object('ok', false, 'error', 'invalid_key_prefix');
        END IF;
    ELSE
        -- Compatibilidad: claves antiguas sin segmento de canal → canal por defecto
        IF position(v_prefix_legacy in p_key) <> 1 THEN
            RETURN jsonb_build_object('ok', false, 'error', 'invalid_key_prefix');
        END IF;
        SELECT c.id INTO v_channel
        FROM public.creator_channels c
        WHERE c.owner_id = p_user_id AND c.is_default = true
        LIMIT 1;
        IF v_channel IS NULL THEN
            RETURN jsonb_build_object('ok', false, 'error', 'no_default_channel');
        END IF;
    END IF;

    INSERT INTO public.user_video_storage (user_id, quota_bytes, used_bytes)
    VALUES (p_user_id, (100 * 1024 * 1024), 0)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT quota_bytes, used_bytes INTO v_quota, v_used
    FROM public.user_video_storage
    WHERE user_id = p_user_id
    FOR UPDATE;

    IF v_quota IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'no_storage_row');
    END IF;

    IF v_used + p_bytes > v_quota THEN
        RETURN jsonb_build_object('ok', false, 'error', 'quota_exceeded', 'quota_bytes', v_quota, 'used_bytes', v_used);
    END IF;

    INSERT INTO public.user_video_files (
        user_id, channel_id, title, r2_key, public_url, bytes, content_type,
        description, thumbnail_url, thumbnail_r2_key, visibility
    )
    VALUES (
        p_user_id,
        v_channel,
        NULLIF(trim(COALESCE(p_title, '')), ''),
        p_key,
        p_public_url,
        p_bytes,
        NULLIF(trim(COALESCE(p_content_type, '')), ''),
        CASE WHEN length(v_desc) > 2000 THEN left(v_desc, 2000) ELSE v_desc END,
        v_thumb_url,
        v_thumb_key,
        v_vis
    )
    RETURNING id INTO v_id;

    UPDATE public.user_video_storage
    SET used_bytes = used_bytes + p_bytes,
        updated_at = now()
    WHERE user_id = p_user_id;

    SELECT used_bytes INTO v_used FROM public.user_video_storage WHERE user_id = p_user_id;

    RETURN jsonb_build_object('ok', true, 'file_id', v_id, 'used_bytes', v_used);
EXCEPTION
    WHEN unique_violation THEN
        RETURN jsonb_build_object('ok', false, 'error', 'duplicate_key');
END;
$$;

REVOKE ALL ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text, text, uuid) TO service_role;

CREATE INDEX IF NOT EXISTS user_video_files_channel_id_created_idx
    ON public.user_video_files (channel_id, created_at DESC);
