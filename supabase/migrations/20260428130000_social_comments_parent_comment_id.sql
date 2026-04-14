-- Respuestas a comentarios (mismo post); borrar padre elimina hijos en cascada.
ALTER TABLE public.social_comments
    ADD COLUMN IF NOT EXISTS parent_comment_id uuid REFERENCES public.social_comments (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS social_comments_post_parent_idx
    ON public.social_comments (post_id, parent_comment_id);
