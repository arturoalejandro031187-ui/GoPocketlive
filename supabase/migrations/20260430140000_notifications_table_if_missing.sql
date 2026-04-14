-- Tabla base en proyecto Live (si nunca existió, la API devolvía lista vacía sin error explícito).
-- Coexisten columnas modernas y legado (message/link/"read") para compatibilidad con inserts antiguos.
CREATE TABLE IF NOT EXISTS public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    type text,
    kind text,
    title text,
    body text,
    message text,
    link_to text,
    link text,
    data jsonb DEFAULT '{}'::jsonb,
    is_read boolean DEFAULT false,
    "read" boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS notifications_user_id_created_at_idx
    ON public.notifications (user_id, created_at DESC);

COMMENT ON TABLE public.notifications IS 'Notificaciones in-app; la API usa service role. Realtime opcional con RLS propio si lo activas.';
