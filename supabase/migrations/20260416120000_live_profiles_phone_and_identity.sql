-- Live standalone: columnas que el panel admin (creator-applications) y el perfil esperan en public.profiles.
-- Error típico sin esto: "column profiles.phone does not exist"

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS birth_date date;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS first_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nickname_changed_at timestamptz;

COMMENT ON COLUMN public.profiles.phone IS 'Teléfono de contacto (perfil / solicitud creador)';
COMMENT ON COLUMN public.profiles.nickname_changed_at IS 'Último cambio de apodo (cooldown 15 días en API; ver migración 20260410180000).';
