-- El vendedor del anuncio no puede publicar filas de pregunta como comprador (solo espectadores preguntan).

DROP POLICY IF EXISTS gomart_listing_questions_insert_authenticated ON public.gomart_listing_questions;

CREATE POLICY gomart_listing_questions_insert_authenticated
  ON public.gomart_listing_questions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.gomart_listings l
      WHERE l.id = listing_id
        AND l.seller_id IS DISTINCT FROM auth.uid()
    )
  );
