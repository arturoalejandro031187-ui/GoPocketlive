-- Versiones de apps móviles (APK Android) publicadas desde el panel admin.

CREATE TABLE IF NOT EXISTS public.mobile_app_releases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    platform text NOT NULL DEFAULT 'android' CHECK (platform = 'android'),
    version_name text NOT NULL,
    version_code integer NOT NULL,
    storage_key text NOT NULL,
    public_url text NOT NULL,
    file_size_bytes bigint,
    release_notes text,
    is_latest boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS mobile_app_releases_platform_latest_idx ON public.mobile_app_releases (platform, is_latest)
WHERE
    is_latest = true;

CREATE INDEX IF NOT EXISTS mobile_app_releases_created_idx ON public.mobile_app_releases (created_at DESC);

COMMENT ON TABLE public.mobile_app_releases IS 'APK Android (u otras builds): URL pública en R2 + metadatos para actualizaciones.';

ALTER TABLE public.mobile_app_releases ENABLE ROW LEVEL SECURITY;
