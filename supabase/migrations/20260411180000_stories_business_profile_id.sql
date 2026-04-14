-- Historias publicadas como página de empresa (dueño = user_id; contexto = business_profile_id)

ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS business_profile_id uuid REFERENCES public.business_profiles (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS stories_business_profile_id_idx
  ON public.stories (business_profile_id)
  WHERE business_profile_id IS NOT NULL;

COMMENT ON COLUMN public.stories.business_profile_id IS 'Si no es null, la historia se muestra en el muro del negocio; user_id sigue siendo el dueño (auth).';
