-- Post de muro generado por live: enlazar al negocio cuando la sesión ya era “como empresa”.
-- Así el muro de empresa y los permisos de borrado (dueño del negocio) son coherentes.

ALTER TABLE public.social_posts
    ADD COLUMN IF NOT EXISTS business_profile_id uuid REFERENCES public.business_profiles (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS social_posts_business_profile_id_idx
    ON public.social_posts (business_profile_id)
    WHERE business_profile_id IS NOT NULL;

UPDATE public.social_posts sp
SET business_profile_id = ls.business_profile_id
FROM public.live_sessions ls
    INNER JOIN public.business_profiles bp ON bp.id = ls.business_profile_id
WHERE sp.live_session_id = ls.id
  AND ls.business_profile_id IS NOT NULL
  AND sp.user_id = bp.owner_id
  AND sp.business_profile_id IS NULL;

COMMENT ON COLUMN public.social_posts.business_profile_id IS
    'Publicación como página de empresa; user_id sigue siendo el dueño (auth).';
