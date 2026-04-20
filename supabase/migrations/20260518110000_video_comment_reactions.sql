-- Reacciones para comentarios de videos del canal (emoji feliz, no me gusta, corazon)

CREATE TABLE IF NOT EXISTS public.user_video_file_comment_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    comment_id UUID NOT NULL REFERENCES public.user_video_file_comments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reaction TEXT NOT NULL CHECK (reaction IN ('smile', 'dislike', 'heart')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (comment_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_uvf_comment_reactions_comment
    ON public.user_video_file_comment_reactions (comment_id);

CREATE INDEX IF NOT EXISTS idx_uvf_comment_reactions_user
    ON public.user_video_file_comment_reactions (user_id);

ALTER TABLE public.user_video_file_comment_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "video_comment_reactions_read_public"
    ON public.user_video_file_comment_reactions FOR SELECT
    USING (true);

CREATE POLICY "video_comment_reactions_insert_own"
    ON public.user_video_file_comment_reactions FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "video_comment_reactions_update_own"
    ON public.user_video_file_comment_reactions FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "video_comment_reactions_delete_own"
    ON public.user_video_file_comment_reactions FOR DELETE
    USING (auth.uid() = user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.user_video_file_comment_reactions;
