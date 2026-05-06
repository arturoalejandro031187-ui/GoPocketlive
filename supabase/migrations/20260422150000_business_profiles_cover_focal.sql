-- Encuadre de portada (object-position) para perfiles de empresa, alineado con profiles.cover_focal_*.
ALTER TABLE public.business_profiles
    ADD COLUMN IF NOT EXISTS cover_focal_x double precision DEFAULT 0.5,
    ADD COLUMN IF NOT EXISTS cover_focal_y double precision DEFAULT 0.5;

COMMENT ON COLUMN public.business_profiles.cover_focal_x IS '0 = izquierda, 0.5 = centro, 1 = derecha — encuadre horizontal de la portada.';
COMMENT ON COLUMN public.business_profiles.cover_focal_y IS '0 = arriba, 0.5 = centro, 1 = abajo — encuadre vertical de la portada.';

ALTER TABLE public.business_profiles DROP CONSTRAINT IF EXISTS business_profiles_cover_focal_x_check;
ALTER TABLE public.business_profiles ADD CONSTRAINT business_profiles_cover_focal_x_check
    CHECK (cover_focal_x IS NULL OR (cover_focal_x >= 0 AND cover_focal_x <= 1));

ALTER TABLE public.business_profiles DROP CONSTRAINT IF EXISTS business_profiles_cover_focal_y_check;
ALTER TABLE public.business_profiles ADD CONSTRAINT business_profiles_cover_focal_y_check
    CHECK (cover_focal_y IS NULL OR (cover_focal_y >= 0 AND cover_focal_y <= 1));
