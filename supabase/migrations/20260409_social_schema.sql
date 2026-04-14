-- ═══════════════════════════════════════════════════════════════
-- GoPocket Live — Social Network Schema
-- Tablas de posts, likes, seguidores, comentarios
-- ═══════════════════════════════════════════════════════════════

-- ── 1. Publicaciones (texto + imágenes) ─────────────────────────
CREATE TABLE IF NOT EXISTS social_posts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body        TEXT,
  images      TEXT[] DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS social_posts_user_id_idx ON social_posts(user_id);
CREATE INDEX IF NOT EXISTS social_posts_created_at_idx ON social_posts(created_at DESC);

-- ── 2. Reacciones / Likes ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS social_reactions (
  id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id  UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  user_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji    TEXT NOT NULL DEFAULT '❤️',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS social_reactions_post_id_idx ON social_reactions(post_id);

-- ── 3. Seguidores ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS social_follows (
  follower_id  UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id != following_id)
);

CREATE INDEX IF NOT EXISTS social_follows_follower_idx  ON social_follows(follower_id);
CREATE INDEX IF NOT EXISTS social_follows_following_idx ON social_follows(following_id);

-- ── 4. Comentarios ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS social_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL CHECK (char_length(body) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS social_comments_post_id_idx ON social_comments(post_id);

-- ══════════════════════════════════════════════════════════════════
-- ROW LEVEL SECURITY
-- ══════════════════════════════════════════════════════════════════

-- social_posts
ALTER TABLE social_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read posts"
  ON social_posts FOR SELECT USING (true);

CREATE POLICY "Auth users can insert own posts"
  ON social_posts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Author can update own posts"
  ON social_posts FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Author can delete own posts"
  ON social_posts FOR DELETE
  USING (auth.uid() = user_id);

-- social_reactions
ALTER TABLE social_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read reactions"
  ON social_reactions FOR SELECT USING (true);

CREATE POLICY "Auth users can react"
  ON social_reactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "User can remove own reaction"
  ON social_reactions FOR DELETE
  USING (auth.uid() = user_id);

-- social_follows
ALTER TABLE social_follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can see follows"
  ON social_follows FOR SELECT USING (true);

CREATE POLICY "Auth users can follow"
  ON social_follows FOR INSERT
  WITH CHECK (auth.uid() = follower_id);

CREATE POLICY "User can unfollow"
  ON social_follows FOR DELETE
  USING (auth.uid() = follower_id);

-- social_comments
ALTER TABLE social_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read comments"
  ON social_comments FOR SELECT USING (true);

CREATE POLICY "Auth users can comment"
  ON social_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Author can delete own comment"
  ON social_comments FOR DELETE
  USING (auth.uid() = user_id);
