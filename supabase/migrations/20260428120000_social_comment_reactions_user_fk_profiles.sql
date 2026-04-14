-- Live Standalone: user_id debe referenciar public.profiles (mismo patrón que social_reactions tras 20260409_social_fk_profiles).
-- Si user_id apuntaba a auth.users, el INSERT falla cuando el JWT es del proyecto Auth pero la fila no existe en auth.users del proyecto Live.
ALTER TABLE public.social_comment_reactions
    DROP CONSTRAINT IF EXISTS social_comment_reactions_user_id_fkey;

ALTER TABLE public.social_comment_reactions
    DROP CONSTRAINT IF EXISTS social_comment_reactions_user_id_profiles_fkey;

ALTER TABLE public.social_comment_reactions
    ADD CONSTRAINT social_comment_reactions_user_id_profiles_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles (id) ON DELETE CASCADE;
