-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket-Live-Standalone — UN SOLO SCRIPT (producción)
-- Ejecutar SOLO en el proyecto Supabase "GoPocket-Live-Standalone" (NO en PocketCash).
-- Dashboard → SQL Editor → pegar todo → Run
-- ═══════════════════════════════════════════════════════════════════════════════
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ═══════════════════════════════════════════════════════════════════════════════
-- A) Catálogo de regalos + acceso a salas (access_type, live_access)
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.gift_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  emoji text NOT NULL DEFAULT '🎁',
  price_coins int NOT NULL CHECK (price_coins > 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  rarity text,
  animation_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gift_catalog ADD COLUMN IF NOT EXISTS cooldown_ms int;

UPDATE public.gift_catalog SET is_active = true WHERE is_active IS NULL;

INSERT INTO public.gift_catalog (name, emoji, price_coins, sort_order, rarity, animation_key)
VALUES
  ('Rosa', '🌹', 5, 10, 'common', 'rose'),
  ('Helado', '🍦', 15, 30, 'common', 'icecream'),
  ('Diamante', '💎', 200, 90, 'epic', 'diamond'),
  ('Corona', '👑', 500, 100, 'epic', 'crown'),
  ('León', '🦁', 5000, 130, 'mythic', 'lion')
ON CONFLICT (name) DO NOTHING;

DO $$
BEGIN
  IF to_regclass('public.gift_catalog') IS NOT NULL THEN
    ALTER TABLE public.gift_catalog ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gift_catalog_read" ON public.gift_catalog;
    DROP POLICY IF EXISTS "gift_catalog_select_public" ON public.gift_catalog;
    CREATE POLICY "gift_catalog_select_public"
      ON public.gift_catalog FOR SELECT
      TO anon, authenticated
      USING (coalesce(is_active, true) = true);
  END IF;
END$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'live_sessions' AND column_name = 'access_type'
  ) THEN
    UPDATE public.live_sessions
    SET access_type = 'public'
    WHERE access_type IS NULL
       OR trim(access_type) = ''
       OR lower(trim(access_type)) NOT IN (
            'public', 'private', 'access_code', 'code', 'approval', 'invitation'
          );
  END IF;
END$$;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    INNER JOIN pg_class t ON c.conrelid = t.oid
    INNER JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'live_sessions'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%access_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.live_sessions DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public' AND t.relname = 'live_sessions' AND c.conname = 'live_sessions_access_type_check'
  ) THEN
    ALTER TABLE public.live_sessions
      ADD CONSTRAINT live_sessions_access_type_check CHECK (
        access_type IN (
          'public', 'private', 'access_code', 'code', 'approval', 'invitation'
        )
      );
  END IF;
END$$;

CREATE TABLE IF NOT EXISTS public.live_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.live_sessions (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending',
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT live_access_session_user_unique UNIQUE (session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_live_access_session_id ON public.live_access (session_id);
CREATE INDEX IF NOT EXISTS idx_live_access_user_id ON public.live_access (user_id);
CREATE INDEX IF NOT EXISTS idx_live_access_status ON public.live_access (session_id, status);

ALTER TABLE public.live_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "gp_live_access_select" ON public.live_access;
CREATE POLICY "gp_live_access_select"
  ON public.live_access FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.live_sessions s
      WHERE s.id = live_access.session_id AND s.host_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "gp_live_access_insert_self" ON public.live_access;
CREATE POLICY "gp_live_access_insert_self"
  ON public.live_access FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "gp_live_access_update" ON public.live_access;
CREATE POLICY "gp_live_access_update"
  ON public.live_access FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.live_sessions s
      WHERE s.id = live_access.session_id AND s.host_id = auth.uid()
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.live_sessions s
      WHERE s.id = live_access.session_id AND s.host_id = auth.uid()
    )
  );

-- ═══════════════════════════════════════════════════════════════════════════════
-- B) Chat y regalos: columnas que exige el código (message, transaction_id)
-- ═══════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.live_chat_messages ADD COLUMN IF NOT EXISTS message text;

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

ALTER TABLE public.live_gift_events ADD COLUMN IF NOT EXISTS message text;
ALTER TABLE public.live_gift_events ADD COLUMN IF NOT EXISTS transaction_id uuid;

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

-- ═══════════════════════════════════════════════════════════════════════════════
-- C) live_chat_bans — si la tabla está rota (p.ej. solo tenía created_at), se recrea
-- ═══════════════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF to_regclass('public.live_chat_bans') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'live_chat_bans' AND column_name = 'user_id'
     ) THEN
    EXECUTE 'DROP TABLE public.live_chat_bans CASCADE';
  END IF;
END$$;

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

ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS moderator_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.live_sessions (id) ON DELETE CASCADE;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.live_chat_bans ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_live_chat_bans_user_active
  ON public.live_chat_bans (user_id, is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_live_chat_bans_session ON public.live_chat_bans (session_id);

ALTER TABLE public.live_chat_bans ENABLE ROW LEVEL SECURITY;

-- ═══════════════════════════════════════════════════════════════════════════════
-- D) Cámaras QR (live_camera_codes + respaldo en live_sessions)
-- ═══════════════════════════════════════════════════════════════════════════════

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

ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS masterclass_materials jsonb DEFAULT '[]'::jsonb;

ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS camera_short_codes jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS pdf_reader_highlights jsonb DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
