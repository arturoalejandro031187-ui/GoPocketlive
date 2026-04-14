-- Añadir FK de social_posts.user_id → profiles.id
-- para que PostgREST pueda resolver el JOIN automáticamente

ALTER TABLE social_posts
  ADD CONSTRAINT social_posts_profiles_fk
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE social_reactions
  ADD CONSTRAINT social_reactions_profiles_fk
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE social_follows
  ADD CONSTRAINT social_follows_follower_profiles_fk
  FOREIGN KEY (follower_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE social_follows
  ADD CONSTRAINT social_follows_following_profiles_fk
  FOREIGN KEY (following_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE social_comments
  ADD CONSTRAINT social_comments_profiles_fk
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
