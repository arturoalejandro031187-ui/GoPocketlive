-- Insignias de perfil (verificado azul, creador amarillo), solicitud de creador, INE, tasas configurables

-- ── Perfiles: badges y solicitud creador ─────────────────────────────────────
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS profile_verified_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS content_creator_badge_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS content_creator_badge_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS creator_application_status TEXT NOT NULL DEFAULT 'none'
    CHECK (creator_application_status IN ('none', 'pending', 'approved', 'rejected')),
  ADD COLUMN IF NOT EXISTS creator_application_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS creator_application_admin_note TEXT,
  ADD COLUMN IF NOT EXISTS ine_front_url TEXT,
  ADD COLUMN IF NOT EXISTS ine_back_url TEXT;

COMMENT ON COLUMN public.profiles.profile_verified_at IS 'Insignia azul de verificación (admin)';
COMMENT ON COLUMN public.profiles.content_creator_badge_at IS 'Insignia amarilla creador de contenido (admin tras aprobar solicitud)';
COMMENT ON COLUMN public.profiles.creator_application_status IS 'Flujo solicitud creador: none|pending|approved|rejected';

-- Tasas retención creador (JSON en platform_settings)
INSERT INTO public.platform_settings (key, value, updated_at)
VALUES (
  'creator_tax_rates',
  jsonb_build_object(
    'iva_no_rfc', 16,
    'isr_no_rfc', 20,
    'iva_with_rfc', 8,
    'isr_with_rfc', 2
  ),
  now()
)
ON CONFLICT (key) DO NOTHING;
