-- Bandejas de DM separadas: personal, empresa (business_profiles), canal (creator_channels).
-- Sin mezclar hilos: clave natural ampliada en dm_direct_peers + metadatos en dm_conversations / dm_messages.

-- ── 1) Conversación: contexto de bandeja ───────────────────────────────────
ALTER TABLE public.dm_conversations
    ADD COLUMN IF NOT EXISTS inbox_kind TEXT NOT NULL DEFAULT 'personal';

ALTER TABLE public.dm_conversations
    DROP CONSTRAINT IF EXISTS dm_conversations_inbox_kind_check;

ALTER TABLE public.dm_conversations
    ADD CONSTRAINT dm_conversations_inbox_kind_check
    CHECK (inbox_kind IN ('personal', 'business', 'channel'));

ALTER TABLE public.dm_conversations
    ADD COLUMN IF NOT EXISTS business_profile_id UUID REFERENCES public.business_profiles (id) ON DELETE CASCADE;

ALTER TABLE public.dm_conversations
    ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES public.creator_channels (id) ON DELETE CASCADE;

ALTER TABLE public.dm_conversations
    DROP CONSTRAINT IF EXISTS dm_conversations_inbox_context_chk;

ALTER TABLE public.dm_conversations
    ADD CONSTRAINT dm_conversations_inbox_context_chk CHECK (
        (inbox_kind = 'personal' AND business_profile_id IS NULL AND channel_id IS NULL)
        OR (inbox_kind = 'business' AND business_profile_id IS NOT NULL AND channel_id IS NULL)
        OR (inbox_kind = 'channel' AND channel_id IS NOT NULL AND business_profile_id IS NULL)
    );

UPDATE public.dm_conversations SET inbox_kind = 'personal' WHERE inbox_kind IS NULL;

COMMENT ON COLUMN public.dm_conversations.inbox_kind IS 'personal | business | channel — separa bandejas de mensajes.';
COMMENT ON COLUMN public.dm_conversations.business_profile_id IS 'Si inbox_kind=business, negocio al que aplica el hilo.';
COMMENT ON COLUMN public.dm_conversations.channel_id IS 'Si inbox_kind=channel, canal al que aplica el hilo.';

-- ── 2) dm_direct_peers: varios hilos entre los mismos dos usuarios ─────────
ALTER TABLE public.dm_direct_peers
    ADD COLUMN IF NOT EXISTS context_kind TEXT NOT NULL DEFAULT 'personal';

ALTER TABLE public.dm_direct_peers
    DROP CONSTRAINT IF EXISTS dm_direct_peers_context_kind_check;

ALTER TABLE public.dm_direct_peers
    ADD CONSTRAINT dm_direct_peers_context_kind_check
    CHECK (context_kind IN ('personal', 'business', 'channel'));

ALTER TABLE public.dm_direct_peers
    ADD COLUMN IF NOT EXISTS business_profile_id UUID REFERENCES public.business_profiles (id) ON DELETE CASCADE;

ALTER TABLE public.dm_direct_peers
    ADD COLUMN IF NOT EXISTS channel_id UUID REFERENCES public.creator_channels (id) ON DELETE CASCADE;

UPDATE public.dm_direct_peers
SET
    context_kind = 'personal',
    business_profile_id = NULL,
    channel_id = NULL
WHERE business_profile_id IS NULL AND channel_id IS NULL;

ALTER TABLE public.dm_direct_peers
    DROP CONSTRAINT IF EXISTS dm_direct_peers_context_chk;

ALTER TABLE public.dm_direct_peers
    ADD CONSTRAINT dm_direct_peers_context_chk CHECK (
        (context_kind = 'personal' AND business_profile_id IS NULL AND channel_id IS NULL)
        OR (context_kind = 'business' AND business_profile_id IS NOT NULL AND channel_id IS NULL)
        OR (context_kind = 'channel' AND channel_id IS NOT NULL AND business_profile_id IS NULL)
    );

-- Sustituir PK (user_a,user_b) por id UUID (mantiene filas existentes como contexto personal único)
ALTER TABLE public.dm_direct_peers ADD COLUMN IF NOT EXISTS peer_row_id UUID;

UPDATE public.dm_direct_peers SET peer_row_id = gen_random_uuid() WHERE peer_row_id IS NULL;

ALTER TABLE public.dm_direct_peers ALTER COLUMN peer_row_id SET DEFAULT gen_random_uuid();
ALTER TABLE public.dm_direct_peers ALTER COLUMN peer_row_id SET NOT NULL;

ALTER TABLE public.dm_direct_peers DROP CONSTRAINT IF EXISTS dm_direct_peers_pkey;

ALTER TABLE public.dm_direct_peers ADD PRIMARY KEY (peer_row_id);

DROP INDEX IF EXISTS dm_direct_peers_uq_personal;
CREATE UNIQUE INDEX dm_direct_peers_uq_personal
    ON public.dm_direct_peers (user_a, user_b)
    WHERE context_kind = 'personal';

DROP INDEX IF EXISTS dm_direct_peers_uq_business;
CREATE UNIQUE INDEX dm_direct_peers_uq_business
    ON public.dm_direct_peers (user_a, user_b, business_profile_id)
    WHERE context_kind = 'business';

DROP INDEX IF EXISTS dm_direct_peers_uq_channel;
CREATE UNIQUE INDEX dm_direct_peers_uq_channel
    ON public.dm_direct_peers (user_a, user_b, channel_id)
    WHERE context_kind = 'channel';

-- ── 3) Mensajes: identidad visible al responder como empresa o canal ───────
ALTER TABLE public.dm_messages
    ADD COLUMN IF NOT EXISTS sender_business_profile_id UUID REFERENCES public.business_profiles (id) ON DELETE SET NULL;

ALTER TABLE public.dm_messages
    ADD COLUMN IF NOT EXISTS sender_channel_id UUID REFERENCES public.creator_channels (id) ON DELETE SET NULL;

ALTER TABLE public.dm_messages
    DROP CONSTRAINT IF EXISTS dm_messages_sender_context_chk;

ALTER TABLE public.dm_messages
    ADD CONSTRAINT dm_messages_sender_context_chk CHECK (
        NOT (
            sender_business_profile_id IS NOT NULL
            AND sender_channel_id IS NOT NULL
        )
    );

COMMENT ON COLUMN public.dm_messages.sender_business_profile_id IS 'Si no null, el remitente habla como esta empresa.';
COMMENT ON COLUMN public.dm_messages.sender_channel_id IS 'Si no null, el remitente habla en nombre de este canal.';

NOTIFY pgrst, 'reload schema';
