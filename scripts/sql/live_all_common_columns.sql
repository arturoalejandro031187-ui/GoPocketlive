-- Parche único para proyecto Supabase LIVE (ejecutar una vez si migras desde Main)
-- Alinea columnas frecuentes con el esquema usado en GoPocket principal + repo.

-- profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS store_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bank_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS clabe text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bank_holder_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rfc text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS birth_date date;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS first_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_name text;

-- live_sessions (acceso, beneficencia, estabilidad, estudio)
ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS access_type text DEFAULT 'public';
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS access_code text;
-- CHECK de access_type + tabla live_access: ver migración 20260402120000_live_access_and_access_type_check.sql
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS beneficencia_cause_text text;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS beneficencia_goal_mxn numeric(14, 2);
ALTER TABLE public.live_sessions
  ADD COLUMN IF NOT EXISTS beneficencia_show_goal_bar boolean NOT NULL DEFAULT true;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS studio_logo_url text;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS host_presence text;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS host_last_seen timestamptz;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS host_offline_candidate boolean DEFAULT false;
ALTER TABLE public.live_sessions ADD COLUMN IF NOT EXISTS ended_by text;

NOTIFY pgrst, 'reload schema';
