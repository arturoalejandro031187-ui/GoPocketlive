-- Reacciones (corazón) en comentarios del muro social; misma identidad que posts (persona o empresa).
CREATE TABLE IF NOT EXISTS public.social_comment_reactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    comment_id uuid NOT NULL REFERENCES public.social_comments (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
    business_profile_id uuid REFERENCES public.business_profiles (id) ON DELETE CASCADE,
    emoji text NOT NULL DEFAULT '❤️',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS social_comment_reactions_comment_id_idx
    ON public.social_comment_reactions (comment_id);

CREATE UNIQUE INDEX IF NOT EXISTS social_comment_reactions_personal_uniq
    ON public.social_comment_reactions (comment_id, user_id)
    WHERE business_profile_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS social_comment_reactions_business_uniq
    ON public.social_comment_reactions (comment_id, user_id, business_profile_id)
    WHERE business_profile_id IS NOT NULL;

ALTER TABLE public.social_comment_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read comment reactions" ON public.social_comment_reactions;
DROP POLICY IF EXISTS "Auth users can react to comments" ON public.social_comment_reactions;
DROP POLICY IF EXISTS "User can remove own comment reaction" ON public.social_comment_reactions;

CREATE POLICY "Anyone can read comment reactions"
    ON public.social_comment_reactions FOR SELECT
    USING (true);

CREATE POLICY "Auth users can react to comments"
    ON public.social_comment_reactions FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "User can remove own comment reaction"
    ON public.social_comment_reactions FOR DELETE
    USING (auth.uid() = user_id);
