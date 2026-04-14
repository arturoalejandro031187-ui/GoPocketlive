-- 20260409230000_social_shared_posts.sql
ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS is_share BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS shared_post_id UUID REFERENCES public.social_posts(id) ON DELETE SET NULL;
ALTER TABLE public.social_posts ADD COLUMN IF NOT EXISTS share_count INTEGER NOT NULL DEFAULT 0;

-- Constraint para prevenir loop infinito de shares
ALTER TABLE public.social_posts ADD CONSTRAINT self_share_check CHECK (shared_post_id IS NULL OR shared_post_id <> id);

-- Indice para mejorar renders
CREATE INDEX IF NOT EXISTS idx_social_posts_shared_post_id ON public.social_posts(shared_post_id);
