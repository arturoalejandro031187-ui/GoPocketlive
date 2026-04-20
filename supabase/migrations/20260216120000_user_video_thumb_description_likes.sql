-- Miniatura, descripción y me gusta en archivos de almacén R2 (user_video_files)

ALTER TABLE public.user_video_files
    ADD COLUMN IF NOT EXISTS description text,
    ADD COLUMN IF NOT EXISTS thumbnail_url text,
    ADD COLUMN IF NOT EXISTS thumbnail_r2_key text,
    ADD COLUMN IF NOT EXISTS like_count integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.user_video_files.description IS 'Texto breve mostrado en el canal (estilo YouTube).';
COMMENT ON COLUMN public.user_video_files.thumbnail_url IS 'URL pública imagen portada (variante large WebP).';
COMMENT ON COLUMN public.user_video_files.thumbnail_r2_key IS 'Prefijo R2 sin -thumb/-medium/-large (para borrar variantes).';

-- Sustituir firma antigua (6 args) por la nueva con miniatura/descripción
DROP FUNCTION IF EXISTS public.storage_video_complete_upload(uuid, text, bigint, text, text, text);

CREATE TABLE IF NOT EXISTS public.user_video_file_likes (
    user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    file_id uuid NOT NULL REFERENCES public.user_video_files (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, file_id)
);

CREATE INDEX IF NOT EXISTS user_video_file_likes_file_idx ON public.user_video_file_likes (file_id);

ALTER TABLE public.user_video_file_likes ENABLE ROW LEVEL SECURITY;

-- Completar subida con metadatos opcionales
CREATE OR REPLACE FUNCTION public.storage_video_complete_upload(
    p_user_id uuid,
    p_key text,
    p_bytes bigint,
    p_title text,
    p_public_url text,
    p_content_type text,
    p_description text DEFAULT NULL,
    p_thumbnail_url text DEFAULT NULL,
    p_thumbnail_r2_key text DEFAULT NULL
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
BEGIN
    IF p_key IS NULL OR p_bytes IS NULL OR p_bytes <= 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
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
        description, thumbnail_url, thumbnail_r2_key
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
        v_thumb_key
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

-- Borrar archivo: devolver también clave de miniatura
CREATE OR REPLACE FUNCTION public.storage_video_delete_file(p_user_id uuid, p_file_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_bytes bigint;
    v_key text;
    v_thumb_key text;
BEGIN
    SELECT bytes, r2_key, thumbnail_r2_key INTO v_bytes, v_key, v_thumb_key
    FROM public.user_video_files
    WHERE id = p_file_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'not_found');
    END IF;

    DELETE FROM public.user_video_files WHERE id = p_file_id AND user_id = p_user_id;

    UPDATE public.user_video_storage
    SET used_bytes = greatest(0, used_bytes - v_bytes),
        updated_at = now()
    WHERE user_id = p_user_id;

    RETURN jsonb_build_object(
        'ok', true,
        'r2_key', v_key,
        'thumbnail_r2_key', v_thumb_key,
        'bytes', v_bytes
    );
END;
$$;

REVOKE ALL ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text, text, text, text) TO service_role;
