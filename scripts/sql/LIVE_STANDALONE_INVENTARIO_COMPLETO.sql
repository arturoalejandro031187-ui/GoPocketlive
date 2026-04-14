-- ═══════════════════════════════════════════════════════════════════════════════
-- GOPOCKET LIVE (Supabase proyecto standalone) — INVENTARIO DE SQL
-- ═══════════════════════════════════════════════════════════════════════════════
-- Este archivo NO sustituye a las migraciones: documenta ORDEN + comprobaciones.
-- Ejecuta en: Dashboard → SQL Editor del proyecto "GoPocket-Live-Standalone".
--
-- ORDEN RECOMENDADO (una sola vez por entorno nuevo; luego solo migraciones nuevas):
--
--   1) supabase/master_live_schema.sql
--      Base: profiles, live_sessions, live_access, wallets, wallet_transactions,
--      gift_catalog, live_gift_events, coin_packages, wallet_topups, subscriptions,
--      app_settings, live_chat_messages, live_soundboard_audios, send_live_gift RPC,
--      RLS básico, seeds gift_catalog + coin_packages + app_settings.
--
--   2) supabase/game_tables_migration.sql
--      Juegos / rifa: live_loteria_*, live_bingo_*, live_rifa_tickets, live_setlist_voting + RLS.
--
--   3) supabase/meeting_tools_migration.sql
--      Q&A y encuestas: live_qa_items, live_polls, live_poll_votes (+ realtime publication;
--      si falla "already member", ignora o quita esas líneas ALTER PUBLICATION).
--
--   4) supabase/migrations/*.sql en orden cronológico (nombre de archivo):
--      20250320_radio_studio.sql
--      20250324_*.sql
--      20250325_*.sql
--      20260331120000_live_rpc_hours_reactions.sql
--      20260331120100_live_rpc_subscribe_withdraw_topup.sql  (requiere tablas RPC previas)
--      20260331140000_live_profiles_nickname.sql
--      20260331150000_live_sessions_is_platform.sql
--      20260331160000_fix_mirroring_profiles_fk.sql
--      20260331170000_live_ads_platform_rifa_rename.sql
--      20260401120000_rls_splinter_hardening.sql
--      20260401130000_rls_linter_errors_batch.sql
--      20260401140000_fix_function_search_path_public.sql
--      20260402120000_live_access_and_access_type_check.sql
--
--   5) scripts/sql/supabase_live_ejecutar_todo.sql
--      Parche rápido idempotente: seed gift_catalog, live_access + políticas, access_type CHECK.
--
-- POST-CONFIGURACIÓN MANUAL (datos de negocio, no automatizar ciegamente):
--   - app_settings.master_account_id = UUID de tesorería (perfil en auth.users + profiles).
--   - INSERT en wallets para esa cuenta maestra si send_live_gift debe cobrar comisión.
--   - admin_users / flags según tu despliegue (tabla puede estar en otro proyecto según arquitectura).
--
-- ═══════════════════════════════════════════════════════════════════════════════
-- BLOQUE DE VERIFICACIÓN (ejecutar cuando quieras auditar el proyecto)
-- ═══════════════════════════════════════════════════════════════════════════════

-- Tablas core esperadas (ajusta la lista si añadiste features)
SELECT c.relname AS table_name
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
    'profiles', 'live_sessions', 'live_access', 'wallets', 'wallet_transactions',
    'gift_catalog', 'live_gift_events', 'coin_packages', 'wallet_topups',
    'app_settings', 'live_chat_messages', 'live_soundboard_audios',
    'live_rifa_tickets', 'live_loteria_status', 'live_bingo_status',
    'live_qa_items', 'live_polls', 'live_poll_votes'
  )
ORDER BY c.relname;

-- Catálogo de regalos (debe ser > 0 para la Tienda de Regalos)
SELECT COUNT(*) AS gift_catalog_rows,
       COUNT(*) FILTER (WHERE coalesce(is_active, true)) AS active_rows
FROM public.gift_catalog;

-- RPC crítica para regalos en vivo
SELECT proname FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND proname IN ('send_live_gift');

-- Tesorería (send_live_gift falla si master_account_id es NULL)
SELECT id, master_account_id, live_commission_rate FROM public.app_settings WHERE id = 1;

-- Políticas live_access
SELECT policyname, cmd FROM pg_policies WHERE tablename = 'live_access' ORDER BY policyname;

-- Constraint access_type en live_sessions
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.live_sessions'::regclass
  AND conname LIKE '%access%';

-- Fin inventario
