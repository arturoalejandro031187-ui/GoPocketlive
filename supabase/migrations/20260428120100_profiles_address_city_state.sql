-- Vista espectador beneficencia: ciudad/estado desde perfil (API /api/live/gifts).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address_city text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address_state text;

COMMENT ON COLUMN public.profiles.address_city IS 'Municipio o ciudad (perfil; opcional en donadores beneficencia).';
COMMENT ON COLUMN public.profiles.address_state IS 'Estado o entidad (perfil; opcional en donadores beneficencia).';
