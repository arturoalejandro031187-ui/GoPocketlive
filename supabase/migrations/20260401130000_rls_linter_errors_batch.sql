-- ═══════════════════════════════════════════════════════════════════════════════
-- Cierra ERROR del linter: rls_disabled_in_public + sensitive_columns_exposed
-- Tablas: live_coupons, live_camera_codes, gift_card_redeem_attempts, coin_packages,
--         live_skins_catalog, reviews, event_questions, event_registrations
--
-- Ejecuta en el MISMO proyecto Supabase donde el linter mostró esos errores.
-- Si una tabla no existe en ese proyecto, el bloque DO la omite.
-- Tras ejecutar: Security Advisor → Rerun.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── live_camera_codes: tokens sensibles — solo service_role (sin políticas públicas) ───
DO $$
BEGIN
  IF to_regclass('public.live_camera_codes') IS NOT NULL THEN
    ALTER TABLE public.live_camera_codes ENABLE ROW LEVEL SECURITY;
  END IF;
END$$;

-- ─── live_coupons: la app usa API con service_role — RLS sin políticas públicas ───
DO $$
BEGIN
  IF to_regclass('public.live_coupons') IS NOT NULL THEN
    ALTER TABLE public.live_coupons ENABLE ROW LEVEL SECURITY;
  END IF;
END$$;

-- ─── gift_card_redeem_attempts ───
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

-- ─── coin_packages ───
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

-- ─── live_skins_catalog ───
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

-- ─── reviews (dashboard Reputación: seller_id; comprador si existe buyer_id) ───
DO $$
BEGIN
  IF to_regclass('public.reviews') IS NOT NULL THEN
    ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "gp_reviews_select_participant" ON public.reviews;
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'buyer_id'
    ) THEN
      CREATE POLICY "gp_reviews_select_participant"
        ON public.reviews FOR SELECT
        TO authenticated
        USING (seller_id = auth.uid() OR buyer_id = auth.uid());
    ELSE
      CREATE POLICY "gp_reviews_select_participant"
        ON public.reviews FOR SELECT
        TO authenticated
        USING (seller_id = auth.uid());
    END IF;
  END IF;
END$$;

-- ─── event_questions: solo rutas API (service_role) ───
DO $$
BEGIN
  IF to_regclass('public.event_questions') IS NOT NULL THEN
    ALTER TABLE public.event_questions ENABLE ROW LEVEL SECURITY;
  END IF;
END$$;

-- ─── event_registrations: solo API o ajusta columnas si el cliente lee directo ───
DO $$
BEGIN
  IF to_regclass('public.event_registrations') IS NOT NULL THEN
    ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
    -- Si el front lee esta tabla con Supabase, descomenta y adapta (user_id / attendee_id / etc.):
    -- DROP POLICY IF EXISTS "gp_event_registrations_own" ON public.event_registrations;
    -- CREATE POLICY "gp_event_registrations_own"
    --   ON public.event_registrations FOR SELECT TO authenticated
    --   USING (user_id = auth.uid());
  END IF;
END$$;
