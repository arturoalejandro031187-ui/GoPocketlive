-- Vistas (impresiones) y reproducciones por archivo de vídeo del almacén (canal + posts que usen la misma URL)

ALTER TABLE public.user_video_files
    ADD COLUMN IF NOT EXISTS view_count bigint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS play_count bigint NOT NULL DEFAULT 0;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_video_files_view_count_non_negative'
    ) THEN
        ALTER TABLE public.user_video_files
            ADD CONSTRAINT user_video_files_view_count_non_negative CHECK (view_count >= 0);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_video_files_play_count_non_negative'
    ) THEN
        ALTER TABLE public.user_video_files
            ADD CONSTRAINT user_video_files_play_count_non_negative CHECK (play_count >= 0);
    END IF;
END $$;

COMMENT ON COLUMN public.user_video_files.view_count IS 'Veces que se contó una vista (p. ej. primera impresión por sesión en el cliente).';
COMMENT ON COLUMN public.user_video_files.play_count IS 'Inicios de reproducción (evento play del reproductor).';

CREATE OR REPLACE FUNCTION public.user_video_increment_stats(p_file_id uuid, p_event text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_view bigint;
    v_play bigint;
BEGIN
    IF p_file_id IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_file_id');
    END IF;

    IF p_event = 'view' THEN
        UPDATE public.user_video_files
        SET view_count = view_count + 1
        WHERE id = p_file_id
        RETURNING view_count, play_count INTO v_view, v_play;
    ELSIF p_event = 'play' THEN
        UPDATE public.user_video_files
        SET play_count = play_count + 1
        WHERE id = p_file_id
        RETURNING view_count, play_count INTO v_view, v_play;
    ELSE
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_event');
    END IF;

    IF v_view IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'error', 'not_found');
    END IF;

    RETURN jsonb_build_object('ok', true, 'view_count', v_view, 'play_count', v_play);
END;
$$;
