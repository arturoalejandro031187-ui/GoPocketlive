-- Respuestas del vendedor a preguntas GoMart (texto en la misma fila).

ALTER TABLE public.gomart_listing_questions
  ADD COLUMN IF NOT EXISTS answer_body text,
  ADD COLUMN IF NOT EXISTS answer_created_at timestamptz;

COMMENT ON COLUMN public.gomart_listing_questions.answer_body IS 'Respuesta pública del vendedor (mismo anuncio).';
COMMENT ON COLUMN public.gomart_listing_questions.answer_created_at IS 'Cuándo respondió el vendedor.';

ALTER TABLE public.gomart_listing_questions
  DROP CONSTRAINT IF EXISTS gomart_listing_questions_answer_body_len;
ALTER TABLE public.gomart_listing_questions
  ADD CONSTRAINT gomart_listing_questions_answer_body_len
  CHECK (answer_body IS NULL OR char_length(trim(answer_body)) BETWEEN 1 AND 2000);

-- Las respuestas se actualizan solo vía API Next (service_role); sin política UPDATE pública
-- para evitar que un cliente edite el cuerpo de la pregunta de otro.
