-- Pausar publicación (solo admin ve) y borrado programado (7 días naturales → R2 + filas).

ALTER TABLE public.creator_channels
    ADD COLUMN IF NOT EXISTS publication_paused boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS deletion_scheduled_at timestamptz NULL;

COMMENT ON COLUMN public.creator_channels.publication_paused IS 'Si true, el canal no es visible para nadie excepto el dueño en vistas públicas/API.';
COMMENT ON COLUMN public.creator_channels.deletion_scheduled_at IS 'Cuando llegue esta fecha (UTC), el cron borra R2 y el canal.';

ALTER TABLE public.business_profiles
    ADD COLUMN IF NOT EXISTS publication_paused boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS deletion_scheduled_at timestamptz NULL;

COMMENT ON COLUMN public.business_profiles.publication_paused IS 'Si true, el perfil de empresa no es visible salvo para el owner.';
COMMENT ON COLUMN public.business_profiles.deletion_scheduled_at IS 'Fecha a partir de la cual el cron purga R2 y desactiva/borra el negocio.';

CREATE INDEX IF NOT EXISTS creator_channels_deletion_due_idx
    ON public.creator_channels (deletion_scheduled_at)
    WHERE deletion_scheduled_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS business_profiles_deletion_due_idx
    ON public.business_profiles (deletion_scheduled_at)
    WHERE deletion_scheduled_at IS NOT NULL;
