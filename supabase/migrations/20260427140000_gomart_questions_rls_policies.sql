-- GoMart preguntas: RLS estaba activado sin políticas → conexiones con anon/authenticated
-- (p. ej. explorador SQL o un cliente futuro) no veían filas. La API con service_role ya bypassa RLS.
--
-- Si ves "relation gomart_listing_questions does not exist", este bloque crea la tabla
-- (requiere que ya exista public.gomart_listings del MVP). Si no tienes gomart_listings,
-- ejecuta antes todo supabase/migrations/20260426170000_gomart_mvp.sql

CREATE TABLE IF NOT EXISTS public.gomart_listing_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.gomart_listings (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 2 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gomart_questions_listing_created_idx
  ON public.gomart_listing_questions (listing_id, created_at ASC);

ALTER TABLE public.gomart_listing_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS gomart_listing_questions_select_public ON public.gomart_listing_questions;
CREATE POLICY gomart_listing_questions_select_public
  ON public.gomart_listing_questions
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS gomart_listing_questions_insert_authenticated ON public.gomart_listing_questions;
CREATE POLICY gomart_listing_questions_insert_authenticated
  ON public.gomart_listing_questions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);
