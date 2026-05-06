-- Cuentas operadas como bots / cuentas de demostración para el panel admin «publicar-bots».
-- Solo filas con is_bot = true aparecen en el listado y aceptan override de subida/publicación.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_bot boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.is_bot IS
    'Si true, la cuenta puede usarse desde /dashboard/admin/publicar-bots (listado y publicar en su nombre).';

CREATE INDEX IF NOT EXISTS profiles_is_bot_true_idx ON public.profiles (updated_at DESC) WHERE is_bot = true;
