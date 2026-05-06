-- Columnas de identidad en public.profiles (registro web, /api/profile, ensure-profile).
-- Idempotente: no falla si ya existían (p. ej. tras 20260416120000_live_profiles_phone_and_identity.sql).
--
-- Aplica este SQL en cada proyecto Supabase que tenga public.profiles usado por la app:
--   - Proyecto Live (SUPABASE_URL_LIVE) si aplica
--   - Proyecto Auth / principal (SUPABASE_URL) si profiles vive ahí también

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS first_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_name text;

COMMENT ON COLUMN public.profiles.phone IS 'Teléfono de contacto (perfil / registro; mínimo validado en API).';
COMMENT ON COLUMN public.profiles.first_name IS 'Nombre(s); sincronizado desde user_metadata (signUp/OAuth) o PUT /api/profile.';
COMMENT ON COLUMN public.profiles.last_name IS 'Apellidos (paterno + materno en un solo texto); user_metadata o PUT /api/profile.';
