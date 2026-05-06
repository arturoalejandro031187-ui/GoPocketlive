-- Comentarios en muro publicados como identidad de canal (creator_channels).
ALTER TABLE public.social_comments
    ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES public.creator_channels (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS social_comments_channel_id_idx
    ON public.social_comments (channel_id)
    WHERE channel_id IS NOT NULL;

COMMENT ON COLUMN public.social_comments.channel_id IS 'Si existe, el comentario se muestra como el canal (dueño = user_id).';
