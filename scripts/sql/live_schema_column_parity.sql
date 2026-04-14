-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live — Paridad de columnas con el código (app/api/chat, purchase, gifts)
-- Ejecutar en SQL Editor del proyecto Supabase LIVE (producción).
-- Idempotente: usa IF NOT EXISTS / DO blocks donde aplica.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1) live_chat_messages: la app usa `message`; esquemas viejos tenían solo `content`
ALTER TABLE public.live_chat_messages
  ADD COLUMN IF NOT EXISTS message text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'live_chat_messages' AND column_name = 'content'
  ) THEN
    EXECUTE $q$
      UPDATE public.live_chat_messages
      SET message = COALESCE(NULLIF(trim(message), ''), content, '')
      WHERE message IS NULL OR trim(message) = '';
    $q$;
  ELSE
    UPDATE public.live_chat_messages SET message = COALESCE(message, '') WHERE message IS NULL;
  END IF;
END$$;

-- NOT NULL para alinear con inserts del API (siempre envían message)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'live_chat_messages'
      AND column_name = 'message' AND is_nullable = 'YES'
  ) THEN
    UPDATE public.live_chat_messages SET message = '' WHERE message IS NULL;
    ALTER TABLE public.live_chat_messages ALTER COLUMN message SET NOT NULL;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'live_chat_messages.message NOT NULL omitido: %', SQLERRM;
END$$;

-- ─── 2) live_gift_events: código inserta `transaction_id` y SELECT incluye `message`
ALTER TABLE public.live_gift_events
  ADD COLUMN IF NOT EXISTS message text;

ALTER TABLE public.live_gift_events
  ADD COLUMN IF NOT EXISTS transaction_id uuid;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'live_gift_events' AND column_name = 'tx_purchase_id'
  ) THEN
    EXECUTE $q$
      UPDATE public.live_gift_events
      SET transaction_id = tx_purchase_id
      WHERE transaction_id IS NULL AND tx_purchase_id IS NOT NULL;
    $q$;
  END IF;
END$$;

-- ─── 3) live_chat_bans (moderación chat — app/api/chat/moderate)
CREATE TABLE IF NOT EXISTS public.live_chat_bans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  moderator_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  session_id uuid REFERENCES public.live_sessions (id) ON DELETE CASCADE,
  action text NOT NULL,
  reason text,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Si la tabla ya existía vieja (sin session_id u otras columnas), completar esquema
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS moderator_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.live_sessions (id) ON DELETE CASCADE;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_live_chat_bans_user_active
  ON public.live_chat_bans (user_id, is_active)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_live_chat_bans_session
  ON public.live_chat_bans (session_id);

ALTER TABLE public.live_chat_bans ENABLE ROW LEVEL SECURITY;
-- Sin políticas para anon/authenticated: solo acceso con service_role (rutas API).

NOTIFY pgrst, 'reload schema';
