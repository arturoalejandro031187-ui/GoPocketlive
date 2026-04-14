-- ═══════════════════════════════════════════════════════════════════════════════
-- RLS Splinter / auditoría — endurecimiento perimetral (idempotente)
-- ═══════════════════════════════════════════════════════════════════════════════
-- IMPORTANTE:
-- - En Supabase, el rol `service_role` OMITE RLS. Las rutas API (Vercel) que usan
--   SUPABASE_SERVICE_ROLE_KEY_* siguen pudiendo leer/escribir sin políticas públicas.
-- - El cliente (anon + JWT) queda sujeto a las políticas siguientes.
--
-- EJECUCIÓN: dos bloques en DOS proyectos distintos si aplica:
--   PARTE A → SQL Editor del proyecto "GoPocket-Live-Standalone"
--   PARTE B → SQL Editor del proyecto central (Auth / marketplace) donde viven
--             reviews, event_questions, live_coupons, app_settings (SectionMessage), etc.
--
-- Tras ejecutar: Dashboard → Database → Linter / Security Advisor → Rerun.
-- Prueba manual: live (live_access, voz), monedero, skins, topup, cupones (host).
-- ═══════════════════════════════════════════════════════════════════════════════


-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- PARTE A — GoPocket-Live-Standalone
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

-- ─── live_camera_codes: solo backend (tokens LiveKit). Sin políticas para anon/auth. ───
DO $$
BEGIN
  IF to_regclass('public.live_camera_codes') IS NOT NULL THEN
    ALTER TABLE public.live_camera_codes ENABLE ROW LEVEL SECURITY;
    -- Sin políticas → anon/authenticated no acceden; service_role bypass.
  END IF;
END$$;

-- ─── coin_packages: catálogo público de lectura; escritura solo vía service_role. ───
DO $$
BEGIN
  IF to_regclass('public.coin_packages') IS NOT NULL THEN
    ALTER TABLE public.coin_packages ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_coin_packages_select_public" ON public.coin_packages;
    CREATE POLICY "gp_coin_packages_select_public"
      ON public.coin_packages FOR SELECT
      TO anon, authenticated
      USING (coalesce(is_active, true) = true);
  END IF;
END$$;

-- ─── live_skins_catalog: lectura de catálogo; compra vía API. ───
DO $$
BEGIN
  IF to_regclass('public.live_skins_catalog') IS NOT NULL THEN
    ALTER TABLE public.live_skins_catalog ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_live_skins_catalog_select_public" ON public.live_skins_catalog;
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'live_skins_catalog' AND column_name = 'is_active'
    ) THEN
      EXECUTE $sql$
        CREATE POLICY "gp_live_skins_catalog_select_public"
        ON public.live_skins_catalog FOR SELECT
        TO anon, authenticated
        USING (coalesce(is_active, true) = true)
      $sql$;
    ELSE
      EXECUTE $sql$
        CREATE POLICY "gp_live_skins_catalog_select_public"
        ON public.live_skins_catalog FOR SELECT
        TO anon, authenticated
        USING (true)
      $sql$;
    END IF;
  END IF;
END$$;

-- ─── admin_users: el cliente solo debe comprobar si existe la fila propia. ───
DO $$
BEGIN
  IF to_regclass('public.admin_users') IS NOT NULL THEN
    ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_admin_users_select_self" ON public.admin_users;
    CREATE POLICY "gp_admin_users_select_self"
      ON public.admin_users FOR SELECT
      TO authenticated
      USING (user_id = auth.uid());
    -- Sin INSERT/UPDATE/DELETE para authenticated → solo service_role / SQL manual.
  END IF;
END$$;

-- ─── app_settings (Live): monedero lee master_account_id con cliente Live. ───
DO $$
BEGIN
  IF to_regclass('public.app_settings') IS NOT NULL THEN
    ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_app_settings_select_auth" ON public.app_settings;
    CREATE POLICY "gp_app_settings_select_auth"
      ON public.app_settings FOR SELECT
      TO authenticated
      USING (true);
    -- Opcional: permitir lectura mínima a anon si alguna vista pública lo necesita (descomenta):
    -- DROP POLICY IF EXISTS "gp_app_settings_select_anon" ON public.app_settings;
    -- CREATE POLICY "gp_app_settings_select_anon" ON public.app_settings FOR SELECT TO anon USING (id = 1);
  END IF;
END$$;

-- ─── live_access: host ve filas de su sesión; usuario ve la suya (realtime). ───
DO $$
BEGIN
  IF to_regclass('public.live_access') IS NOT NULL THEN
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
  END IF;
END$$;

-- ─── wallet_topups: solo webhooks / API (service_role). ───
DO $$
BEGIN
  IF to_regclass('public.wallet_topups') IS NOT NULL THEN
    ALTER TABLE public.wallet_topups ENABLE ROW LEVEL SECURITY;
  END IF;
END$$;

-- ─── gift_card_redeem_attempts (si existe): auditoría por usuario. ───
DO $$
BEGIN
  IF to_regclass('public.gift_card_redeem_attempts') IS NOT NULL THEN
    ALTER TABLE public.gift_card_redeem_attempts ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_gift_redeem_select_self" ON public.gift_card_redeem_attempts;
    DROP POLICY IF EXISTS "gp_gift_redeem_insert_self" ON public.gift_card_redeem_attempts;
    CREATE POLICY "gp_gift_redeem_select_self"
      ON public.gift_card_redeem_attempts FOR SELECT
      TO authenticated
      USING (user_id = auth.uid());
    CREATE POLICY "gp_gift_redeem_insert_self"
      ON public.gift_card_redeem_attempts FOR INSERT
      TO authenticated
      WITH CHECK (user_id = auth.uid());
  END IF;
END$$;


-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- PARTE B — Proyecto Supabase CENTRAL (Auth / marketplace)
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

-- ─── reviews: dashboard Reputación lee filas donde seller_id = usuario. ───
DO $$
BEGIN
  IF to_regclass('public.reviews') IS NOT NULL THEN
    ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_reviews_select_participant" ON public.reviews;
    CREATE POLICY "gp_reviews_select_participant"
      ON public.reviews FOR SELECT
      TO authenticated
      USING (seller_id = auth.uid() OR buyer_id = auth.uid());
    -- Listings públicos suelen ir por API Next; si el cliente lee reviews con anon, añade política aparte.
  END IF;
END$$;

-- ─── event_questions: solo rutas Next (service_role). Sin políticas públicas. ───
DO $$
BEGIN
  IF to_regclass('public.event_questions') IS NOT NULL THEN
    ALTER TABLE public.event_questions ENABLE ROW LEVEL SECURITY;
  END IF;
END$$;

-- ─── live_coupons: CRUD vía API host (service_role). ───
DO $$
BEGIN
  IF to_regclass('public.live_coupons') IS NOT NULL THEN
    ALTER TABLE public.live_coupons ENABLE ROW LEVEL SECURITY;
  END IF;
END$$;

-- ─── app_settings (central): SectionMessage lee section_messages con cliente (a veces sin login). ───
DO $$
BEGIN
  IF to_regclass('public.app_settings') IS NOT NULL THEN
    ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_central_app_settings_select_row1" ON public.app_settings;
    CREATE POLICY "gp_central_app_settings_select_row1"
      ON public.app_settings FOR SELECT
      TO anon, authenticated
      USING (id = 1);
  END IF;
END$$;
