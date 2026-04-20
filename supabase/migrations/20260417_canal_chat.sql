-- Tabla: mensajes del chat en vivo del canal
-- Chat atado al CANAL (channel_owner_id), NO a videos individuales
-- El chat persiste aunque el espectador cambie de video

CREATE TABLE IF NOT EXISTS public.canal_chat_messages (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    body          TEXT NOT NULL CHECK (char_length(body) > 0 AND char_length(body) <= 500),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índice para consultas rápidas por canal
CREATE INDEX IF NOT EXISTS canal_chat_messages_channel_idx
    ON public.canal_chat_messages (channel_owner_id, created_at ASC);

-- Row Level Security
ALTER TABLE public.canal_chat_messages ENABLE ROW LEVEL SECURITY;

-- Lectura pública (cualquiera puede ver el chat del canal)
CREATE POLICY "canal_chat_read_public"
    ON public.canal_chat_messages FOR SELECT
    USING (true);

-- Escritura solo para usuarios autenticados
CREATE POLICY "canal_chat_insert_authenticated"
    ON public.canal_chat_messages FOR INSERT
    WITH CHECK (auth.uid() = user_id);

-- Realtime habilitado para que Supabase pueda transmitir cambios en vivo
ALTER PUBLICATION supabase_realtime ADD TABLE public.canal_chat_messages;
