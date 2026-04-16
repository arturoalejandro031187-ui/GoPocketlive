-- Miniatura personalizada del live (tipo YouTube), URL pública (p. ej. R2).
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS thumbnail_url text;
COMMENT ON COLUMN public.live_sessions.thumbnail_url IS 'Miniatura del live para listados y feed; opcional, host puede subirla desde el estudio.';
