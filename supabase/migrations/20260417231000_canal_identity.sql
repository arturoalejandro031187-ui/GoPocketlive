-- Identidad independiente del Canal de Videos
-- Permite Nombre y Avatar de marca sin afectar el perfil social principal

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS canal_name       TEXT,
    ADD COLUMN IF NOT EXISTS canal_avatar_url  TEXT;

COMMENT ON COLUMN public.profiles.canal_name       IS 'Nombre público del canal de videos (Marca). Por defecto caerá a nickname o full_name.';
COMMENT ON COLUMN public.profiles.canal_avatar_url  IS 'Foto de perfil / Logo exclusivo del canal de videos.';
