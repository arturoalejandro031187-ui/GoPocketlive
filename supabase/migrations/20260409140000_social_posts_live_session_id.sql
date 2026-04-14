-- Vincula publicaciones del muro a una sesión de live (un post por transmisión pública en feed).
ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS live_session_id uuid REFERENCES public.live_sessions(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS social_posts_one_live_session_idx
  ON public.social_posts (live_session_id)
  WHERE live_session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS social_posts_live_session_id_idx
  ON public.social_posts (live_session_id)
  WHERE live_session_id IS NOT NULL;

COMMENT ON COLUMN public.social_posts.live_session_id IS
  'Si está definido, este post representa esa transmisión en el muro (comentarios pueden reflejar el chat del live).';
