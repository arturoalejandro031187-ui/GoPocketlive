-- Fijar publicaciones arriba del muro de perfil (persona) o muro de empresa.
ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS is_pinned_to_profile boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pinned_to_profile_at timestamptz NULL;

COMMENT ON COLUMN public.social_posts.is_pinned_to_profile IS 'Si true, el post se ordena primero en el muro del perfil o del negocio.';
COMMENT ON COLUMN public.social_posts.pinned_to_profile_at IS 'Momento del último pin; orden descendente entre fijados.';

CREATE INDEX IF NOT EXISTS social_posts_profile_pin_idx
  ON public.social_posts (user_id, is_pinned_to_profile DESC, pinned_to_profile_at DESC NULLS LAST)
  WHERE business_profile_id IS NULL AND community_id IS NULL;

CREATE INDEX IF NOT EXISTS social_posts_business_pin_idx
  ON public.social_posts (business_profile_id, is_pinned_to_profile DESC, pinned_to_profile_at DESC NULLS LAST)
  WHERE business_profile_id IS NOT NULL AND community_id IS NULL;
