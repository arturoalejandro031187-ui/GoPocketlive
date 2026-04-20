-- Contrato de listado del canal / almacén: columnas que usa USER_VIDEO_FILES_LIST_COLUMNS (lib/storage/userVideoFilesListSelect.ts).
-- Idempotente. Si 20260519120000 y 20260519140000 ya corrieron, no altera el esquema.
-- Úsalo en SQL Editor si un entorno quedó a medias (p. ej. solo visibilidad sin view_count).

ALTER TABLE public.user_video_files
    ADD COLUMN IF NOT EXISTS view_count bigint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS play_count bigint NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public';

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
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'user_video_files_visibility_check'
    ) THEN
        ALTER TABLE public.user_video_files
            ADD CONSTRAINT user_video_files_visibility_check
            CHECK (visibility IN ('public', 'subscribers', 'private'));
    END IF;
END $$;

COMMENT ON COLUMN public.user_video_files.view_count IS 'Veces que se contó una vista (p. ej. primera impresión por sesión en el cliente).';
COMMENT ON COLUMN public.user_video_files.play_count IS 'Inicios de reproducción (evento play del reproductor).';
COMMENT ON COLUMN public.user_video_files.visibility IS 'public: canal abierto; subscribers: solo suscriptores del canal (regla en API); private: no listar en canal salvo el dueño.';
