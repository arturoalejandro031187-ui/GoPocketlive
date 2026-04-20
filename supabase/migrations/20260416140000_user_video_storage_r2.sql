-- Almacenamiento de vídeos en R2 vendido por cuota (GoCoins en app). Tablas + funciones atómicas.

CREATE TABLE IF NOT EXISTS public.user_video_storage (
    user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
    quota_bytes bigint NOT NULL DEFAULT (100 * 1024 * 1024),
    used_bytes bigint NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT user_video_storage_used_non_negative CHECK (used_bytes >= 0),
    CONSTRAINT user_video_storage_quota_positive CHECK (quota_bytes > 0)
);

CREATE TABLE IF NOT EXISTS public.user_video_files (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    title text,
    r2_key text NOT NULL UNIQUE,
    public_url text NOT NULL,
    bytes bigint NOT NULL,
    content_type text,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT user_video_files_bytes_positive CHECK (bytes > 0)
);

CREATE INDEX IF NOT EXISTS user_video_files_user_id_created_idx
    ON public.user_video_files (user_id, created_at DESC);

ALTER TABLE public.user_video_storage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_video_files ENABLE ROW LEVEL SECURITY;

-- Sin políticas para anon: solo el backend (service role) escribe/lee vía API.

COMMENT ON TABLE public.user_video_storage IS 'Cuota R2 de vídeos por usuario; quota_bytes incluye compras GoCoins.';
COMMENT ON TABLE public.user_video_files IS 'Metadatos de vídeos subidos a R2 bajo prefijo user-videos/{user_id}/';

CREATE OR REPLACE FUNCTION public.storage_video_complete_upload(
    p_user_id uuid,
    p_key text,
    p_bytes bigint,
    p_title text,
    p_public_url text,
    p_content_type text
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

    INSERT INTO public.user_video_files (user_id, title, r2_key, public_url, bytes, content_type)
    VALUES (
        p_user_id,
        NULLIF(trim(COALESCE(p_title, '')), ''),
        p_key,
        p_public_url,
        p_bytes,
        NULLIF(trim(COALESCE(p_content_type, '')), '')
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

CREATE OR REPLACE FUNCTION public.storage_video_delete_file(p_user_id uuid, p_file_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_bytes bigint;
    v_key text;
BEGIN
    SELECT bytes, r2_key INTO v_bytes, v_key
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

    RETURN jsonb_build_object('ok', true, 'r2_key', v_key, 'bytes', v_bytes);
END;
$$;

REVOKE ALL ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.storage_video_delete_file(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storage_video_complete_upload(uuid, text, bigint, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.storage_video_delete_file(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.storage_video_add_quota(p_user_id uuid, p_add_bytes bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_quota bigint;
    v_used bigint;
BEGIN
    IF p_add_bytes IS NULL OR p_add_bytes <= 0 THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_add');
    END IF;

    INSERT INTO public.user_video_storage (user_id, quota_bytes, used_bytes)
    VALUES (p_user_id, (100 * 1024 * 1024), 0)
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE public.user_video_storage
    SET quota_bytes = quota_bytes + p_add_bytes,
        updated_at = now()
    WHERE user_id = p_user_id
    RETURNING quota_bytes, used_bytes INTO v_quota, v_used;

    RETURN jsonb_build_object('ok', true, 'quota_bytes', v_quota, 'used_bytes', v_used);
END;
$$;

REVOKE ALL ON FUNCTION public.storage_video_add_quota(uuid, bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.storage_video_add_quota(uuid, bigint) TO service_role;
