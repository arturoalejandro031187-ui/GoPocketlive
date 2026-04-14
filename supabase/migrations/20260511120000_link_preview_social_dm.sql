-- Vista previa de enlaces (Open Graph) guardada en servidor para posts y DMs.

ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS link_preview JSONB NULL;

ALTER TABLE public.dm_messages
  ADD COLUMN IF NOT EXISTS link_preview JSONB NULL;

COMMENT ON COLUMN public.social_posts.link_preview IS 'Metadatos OG/Twitter resueltos al publicar (título, imagen, etc.)';
COMMENT ON COLUMN public.dm_messages.link_preview IS 'Metadatos OG del primer enlace detectado en body';

NOTIFY pgrst, 'reload schema';
