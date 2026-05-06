-- Una sola fila por (plataforma, version_code) para evitar duplicados al publicar.
CREATE UNIQUE INDEX IF NOT EXISTS mobile_app_releases_platform_version_code_key ON public.mobile_app_releases (platform, version_code);
