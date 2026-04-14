-- Proyecto: Supabase LIVE — SQL Editor
-- Columnas mínimas si faltan (schema cache / access_code / access_type).
-- Importante: el CHECK de access_type debe permitir code, approval, invitation (no solo public/private).
-- Tras esto, aplica en Supabase la migración:
--   supabase/migrations/20260402120000_live_access_and_access_type_check.sql
-- (tabla live_access + CHECK + RLS)

ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS access_type text DEFAULT 'public';

ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS access_code text;

NOTIFY pgrst, 'reload schema';
