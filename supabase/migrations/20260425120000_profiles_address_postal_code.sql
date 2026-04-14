-- Código postal (MX) para autollenar colonia/ciudad/estado desde la API de geolocalización del perfil.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS address_postal_code text;

COMMENT ON COLUMN public.profiles.address_postal_code IS 'Código postal México (5 dígitos); usado con /api/geo/mx-postal para sugerir colonia, ciudad y estado.';
