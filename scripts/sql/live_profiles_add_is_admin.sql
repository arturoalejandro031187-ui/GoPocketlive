-- Proyecto: Supabase LIVE (standalone) — SQL Editor
-- Error: Could not find the 'is_admin' column of 'profiles' in the schema cache

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

-- Refrescar caché de esquema de PostgREST (API)
NOTIFY pgrst, 'reload schema';
