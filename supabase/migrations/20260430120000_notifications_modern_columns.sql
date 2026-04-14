-- Alinea `public.notifications` con el emisor in-app (cuerpo, enlace, leído, kind, payload).
-- Si tu tabla ya tenía message/link/read, estas columnas coexisten; el código intenta ambos formatos.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS kind text;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS body text;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS link_to text;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS is_read boolean DEFAULT false;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS data jsonb DEFAULT '{}'::jsonb;
