-- Códigos QR de cámaras secundarias (tokens LiveKit); solo service_role escribe/lee vía API.
CREATE TABLE IF NOT EXISTS public.live_camera_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  session_id uuid NOT NULL REFERENCES public.live_sessions (id) ON DELETE CASCADE,
  token text NOT NULL,
  livekit_url text NOT NULL,
  identity text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now(),
  CONSTRAINT live_camera_codes_code_key UNIQUE (code)
);

CREATE INDEX IF NOT EXISTS idx_live_camera_codes_code ON public.live_camera_codes (code);
CREATE INDEX IF NOT EXISTS idx_live_camera_codes_session ON public.live_camera_codes (session_id);

ALTER TABLE public.live_camera_codes ENABLE ROW LEVEL SECURITY;

-- Material descargable masterclass (JSON array en la fila de sesión)
ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS masterclass_materials jsonb DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.live_sessions.masterclass_materials IS 'Lista de recursos masterclass: {id,kind,name,url?,description?,size?}';

-- Respaldo para códigos QR de cámara si live_camera_codes no está disponible (mapa code -> payload)
ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS camera_short_codes jsonb DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.live_sessions.camera_short_codes IS 'Códigos QR cámara móvil: { "CODE": { token, livekit_url, identity, expires_at, session_id } }';

ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS pdf_reader_highlights jsonb DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.live_sessions.pdf_reader_highlights IS 'Resaltados PDF lector (array JSON); sync espectadores vía /api/live/pdf-highlights';
