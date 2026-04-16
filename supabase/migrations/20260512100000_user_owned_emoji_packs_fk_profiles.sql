-- user_owned_emoji_packs: misma corrección que social_comment_reactions (20260428120000).
-- En Live standalone, user_id del JWT existe en public.profiles pero no siempre en auth.users del proyecto Live;
-- el INSERT tras gocoin_apply_delta fallaba (FK), se revertía el débito y la tienda mostraba error al guardar.

ALTER TABLE public.user_owned_emoji_packs
    DROP CONSTRAINT IF EXISTS user_owned_emoji_packs_user_id_fkey;

ALTER TABLE public.user_owned_emoji_packs
    DROP CONSTRAINT IF EXISTS user_owned_emoji_packs_user_id_profiles_fkey;

ALTER TABLE public.user_owned_emoji_packs
    ADD CONSTRAINT user_owned_emoji_packs_user_id_profiles_fkey
    FOREIGN KEY (user_id) REFERENCES public.profiles (id) ON DELETE CASCADE;
