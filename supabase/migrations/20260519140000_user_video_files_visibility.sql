-- Visibilidad por archivo: público / solo suscriptores del canal / privado (solo el dueño en el canal público)

ALTER TABLE public.user_video_files
    ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_video_files_visibility_check'
    ) THEN
        ALTER TABLE public.user_video_files
            ADD CONSTRAINT user_video_files_visibility_check
            CHECK (visibility IN ('public', 'subscribers', 'private'));
    END IF;
END $$;

COMMENT ON COLUMN public.user_video_files.visibility IS 'public: canal abierto; subscribers: solo suscriptores del canal (regla en API); private: no listar en canal salvo el dueño.';

-- Firma anterior (9 args, sin visibilidad)
DROP FUNCTION IF EXISTS public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text);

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
    p_visibility text DEFAULT 'public'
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
    v_prefix text := 'user-videos/' || p_user_id::text || '/';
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

    IF position(v_prefix in p_key) <> 1 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_key_prefix');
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
        user_id, title, r2_key, public_url, bytes, content_type,
        description, thumbnail_url, thumbnail_r2_key, visibility
    )
    VALUES (
        p_user_id,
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

REVOKE ALL ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text, text) TO service_role;
