-- Límites de cambio de nombre/handle y color de anillo (avatar) para perfiles de empresa

ALTER TABLE public.business_profiles
    ADD COLUMN IF NOT EXISTS business_name_changed_at timestamptz,
    ADD COLUMN IF NOT EXISTS handle_changed_at timestamptz,
    ADD COLUMN IF NOT EXISTS avatar_ring_color text;

UPDATE public.business_profiles
SET
    business_name_changed_at = COALESCE(business_name_changed_at, created_at, now()),
    handle_changed_at = COALESCE(handle_changed_at, created_at, now())
WHERE business_name_changed_at IS NULL OR handle_changed_at IS NULL;

ALTER TABLE public.business_profiles
    ALTER COLUMN business_name_changed_at SET DEFAULT now(),
    ALTER COLUMN handle_changed_at SET DEFAULT now();

COMMENT ON COLUMN public.business_profiles.business_name_changed_at IS 'Último cambio de nombre comercial; máx. 1 cada 30 días.';
COMMENT ON COLUMN public.business_profiles.handle_changed_at IS 'Último cambio de @handle; máx. 1 cada 15 días.';
COMMENT ON COLUMN public.business_profiles.avatar_ring_color IS 'Clave de color del anillo del avatar (mismo esquema que profiles.avatar_ring_color).';
