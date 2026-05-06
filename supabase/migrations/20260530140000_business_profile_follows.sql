-- Seguidores por perfil de empresa (independientes del perfil personal y de otros negocios del mismo dueño).

CREATE TABLE IF NOT EXISTS public.business_profile_follows (
  business_profile_id UUID NOT NULL REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  follower_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (business_profile_id, follower_id)
);

CREATE INDEX IF NOT EXISTS business_profile_follows_follower_idx
  ON public.business_profile_follows(follower_id);

ALTER TABLE public.business_profile_follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can see business profile follows"
  ON public.business_profile_follows FOR SELECT USING (true);

CREATE POLICY "Auth users can follow business profile"
  ON public.business_profile_follows FOR INSERT
  WITH CHECK (auth.uid() = follower_id);

CREATE POLICY "User can unfollow business profile"
  ON public.business_profile_follows FOR DELETE
  USING (auth.uid() = follower_id);
