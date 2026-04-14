-- ═══════════════════════════════════════════════════════════════════════════════
-- Supabase linter: function_search_path_mutable (WARN)
-- Fija search_path en funciones/procedimientos del esquema public.
-- ═══════════════════════════════════════════════════════════════════════════════
-- Ejecutar en el SQL Editor del proyecto donde el linter liste el problema.
-- Si alguna función falla (extensión, firma rara), verás NOTICE "skip ..." y el resto sigue.
-- Tras ejecutar: Security Advisor → Rerun.
--
-- Referencia: https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable
-- ═══════════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind IN ('f', 'p', 'w')
  LOOP
    BEGIN
      EXECUTE format('ALTER FUNCTION %s SET search_path = pg_catalog, public', r.sig);
    EXCEPTION
      WHEN OTHERS THEN
        RAISE NOTICE 'skip %: %', r.sig, SQLERRM;
    END;
  END LOOP;
END$$;
