-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live — Ejecutar en el proyecto Supabase LIVE (no en Auth/marketplace)
-- Dashboard → SQL Editor → New query → Pegar → Run
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── A) Catálogo de regalos (Tienda de Regalos en vivo / rifa / etc.) ───────────
-- Si la tabla no existe, créala (mismo esquema que master_live_schema.sql).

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

-- Columna opcional usada en migraciones viejas / futuras APIs
ALTER TABLE public.gift_catalog ADD COLUMN IF NOT EXISTS cooldown_ms int;

-- Reactivar filas que quedaron con is_active en NULL (si hubo migraciones viejas)
UPDATE public.gift_catalog
SET is_active = true
WHERE is_active IS NULL;

-- Seed idempotente: no duplica por nombre
INSERT INTO public.gift_catalog (name, emoji, price_coins, sort_order, rarity, animation_key)
VALUES
  ('Rosa', '🌹', 5, 10, 'common', 'rose'),
  ('Helado', '🍦', 15, 30, 'common', 'icecream'),
  ('Diamante', '💎', 200, 90, 'epic', 'diamond'),
  ('Corona', '👑', 500, 100, 'epic', 'crown'),
  ('León', '🦁', 5000, 130, 'mythic', 'lion')
ON CONFLICT (name) DO NOTHING;

-- Lectura pública del catálogo (el cliente suele leer vía API con service_role; esto evita sorpresas con RLS)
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

-- ─── B) Acceso a salas (código / aprobación / mano alzada) — migración completa ─
-- Normalizar access_type inválidos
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
DECLARE
  r RECORD;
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
          'public',
          'private',
          'access_code',
          'code',
          'approval',
          'invitation'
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
  ON public.live_access FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.live_sessions s
      WHERE s.id = live_access.session_id AND s.host_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "gp_live_access_insert_self" ON public.live_access;
CREATE POLICY "gp_live_access_insert_self"
  ON public.live_access FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "gp_live_access_update" ON public.live_access;
CREATE POLICY "gp_live_access_update"
  ON public.live_access FOR UPDATE
  TO authenticated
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

NOTIFY pgrst, 'reload schema';

-- Verificación rápida (opcional: descomenta y ejecuta aparte)
-- SELECT COUNT(*) AS regalos_en_catalogo FROM public.gift_catalog WHERE is_active IS NOT FALSE;
-- SELECT * FROM public.gift_catalog ORDER BY sort_order;
