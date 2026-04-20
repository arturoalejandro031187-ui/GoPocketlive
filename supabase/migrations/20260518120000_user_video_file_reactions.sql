-- Reacciones al video del canal (sonrisa, no me gusta, corazón) — una por usuario y archivo

CREATE TABLE IF NOT EXISTS public.user_video_file_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_id UUID NOT NULL REFERENCES public.user_video_files(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reaction TEXT NOT NULL CHECK (reaction IN ('smile', 'dislike', 'heart')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (file_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_uvf_file_reactions_file
    ON public.user_video_file_reactions (file_id);

CREATE INDEX IF NOT EXISTS idx_uvf_file_reactions_user
    ON public.user_video_file_reactions (user_id);

ALTER TABLE public.user_video_file_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "video_file_reactions_read_public"
    ON public.user_video_file_reactions FOR SELECT
    USING (true);

CREATE POLICY "video_file_reactions_insert_own"
    ON public.user_video_file_reactions FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "video_file_reactions_update_own"
    ON public.user_video_file_reactions FOR UPDATE
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "video_file_reactions_delete_own"
    ON public.user_video_file_reactions FOR DELETE
    USING (auth.uid() = user_id);

-- Migrar me gusta legado (smile)
INSERT INTO public.user_video_file_reactions (file_id, user_id, reaction)
SELECT file_id, user_id, 'smile'::text
FROM public.user_video_file_likes
ON CONFLICT (file_id, user_id) DO NOTHING;

-- Alinear like_count con reacciones tipo smile
UPDATE public.user_video_files u
SET like_count = COALESCE(s.c, 0)
FROM (
    SELECT file_id, COUNT(*)::int AS c
    FROM public.user_video_file_reactions
    WHERE reaction = 'smile'
    GROUP BY file_id
) s
WHERE u.id = s.file_id;

UPDATE public.user_video_files u
SET like_count = 0
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_video_file_reactions r
    WHERE r.file_id = u.id AND r.reaction = 'smile'
);
