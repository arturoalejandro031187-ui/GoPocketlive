-- ═══════════════════════════════════════════════════════════════════════════════
-- Live: live_access (tabla) + access_type alineado con la app (code / approval / invitation)
-- ═══════════════════════════════════════════════════════════════════════════════
-- Contexto:
-- - La API usa access_type: public | code | approval | invitation (lib/live/session-access.ts).
-- - Esquemas antiguos tenían check ('public','private','access_code') → fallaban INSERT/UPDATE.
-- - live_access puede no existir en proyectos creados solo con parches parciales.
-- Idempotente: seguro ejecutar más de una vez.
-- ═══════════════════════════════════════════════════════════════════════════════

-- Normalizar valores fuera del conjunto permitido (evita fallo al añadir CHECK)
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

-- ─── 1) live_sessions: sustituir CHECK de access_type por valores de app + legacy ───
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

ALTER TABLE public.live_sessions
  ADD CONSTRAINT live_sessions_access_type_check CHECK (
    access_type IN (
      'public',
      'private',
      'access_code', -- legacy (sinónimo antiguo de “por código”)
      'code',
      'approval',
      'invitation'
    )
  );

-- ─── 2) Tabla live_access (acceso por aprobación, código, mano alzada / voz) ───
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

COMMENT ON TABLE public.live_access IS
  'Acceso a sala: pending/approved/rejected (entrada), requested/cancelled (voz), revoked.';

-- ─── 3) RLS coherente con 20260401120000_rls_splinter_hardening.sql (idempotente) ───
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
