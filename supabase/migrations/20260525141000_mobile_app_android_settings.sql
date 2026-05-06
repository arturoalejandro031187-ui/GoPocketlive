-- Política global Android: versión mínima obligatoria (bloquear uso hasta actualizar).
CREATE TABLE IF NOT EXISTS public.mobile_app_android_settings (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    minimum_version_code integer,
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.mobile_app_android_settings IS 'Fila única (id=1): versión mínima soportada para forzar actualización en clientes.';

INSERT INTO public.mobile_app_android_settings (id, minimum_version_code)
VALUES (1, NULL)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.mobile_app_android_settings ENABLE ROW LEVEL SECURITY;
