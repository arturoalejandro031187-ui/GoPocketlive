ALTER TABLE public.gomart_listing_questions
  ADD COLUMN IF NOT EXISTS answer_body text,
  ADD COLUMN IF NOT EXISTS answer_created_at timestamptz;

CREATE INDEX IF NOT EXISTS gomart_questions_answered_idx
  ON public.gomart_listing_questions (listing_id, answer_created_at DESC NULLS LAST);
