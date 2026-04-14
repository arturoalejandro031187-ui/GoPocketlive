-- ═══════════════════════════════════════════════════════════════════════════
-- GoPocket Live — Mensajes directos (DM) + presencia + adjuntos
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Conversaciones ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.dm_conversations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind                TEXT NOT NULL DEFAULT 'direct' CHECK (kind IN ('direct', 'group')),
  title               TEXT,
  created_by          UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_at     TIMESTAMPTZ,
  last_message_preview TEXT
);

CREATE INDEX IF NOT EXISTS dm_conversations_updated_idx
  ON public.dm_conversations (updated_at DESC);

-- Par ordenado para DM 1:1 (evita duplicados)
CREATE TABLE IF NOT EXISTS public.dm_direct_peers (
  user_a          UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  user_b          UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.dm_conversations (id) ON DELETE CASCADE,
  PRIMARY KEY (user_a, user_b),
  CONSTRAINT dm_direct_peers_ordered CHECK (user_a::text < user_b::text)
);

CREATE UNIQUE INDEX IF NOT EXISTS dm_direct_peers_conv_idx
  ON public.dm_direct_peers (conversation_id);

-- ── 2. Miembros ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.dm_conversation_members (
  conversation_id UUID NOT NULL REFERENCES public.dm_conversations (id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  last_read_at    TIMESTAMPTZ,
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS dm_members_user_idx ON public.dm_conversation_members (user_id);

-- ── 3. Mensajes ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.dm_messages (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  UUID NOT NULL REFERENCES public.dm_conversations (id) ON DELETE CASCADE,
  sender_id        UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  body             TEXT NOT NULL DEFAULT '',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dm_messages_conv_created_idx
  ON public.dm_messages (conversation_id, created_at DESC);

-- ── 4. Adjuntos (foto, vídeo, archivo, enlace) ────────────────────────────────
CREATE TABLE IF NOT EXISTS public.dm_message_attachments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id  UUID NOT NULL REFERENCES public.dm_messages (id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('image', 'video', 'file', 'link')),
  url         TEXT NOT NULL,
  mime        TEXT,
  file_name   TEXT,
  size_bytes  INT,
  meta        JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS dm_attachments_message_idx ON public.dm_message_attachments (message_id);

-- ── 5. Presencia (heartbeat cliente) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.dm_user_presence (
  user_id         UUID PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  last_active_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  show_online     BOOLEAN NOT NULL DEFAULT true
);

-- ── 6. Trigger: actualizar conversación al nuevo mensaje ─────────────────────
CREATE OR REPLACE FUNCTION public.dm_touch_conversation_on_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.dm_conversations
  SET
    updated_at = now(),
    last_message_at = NEW.created_at,
    last_message_preview = LEFT(
      CASE
        WHEN NEW.body IS NOT NULL AND btrim(NEW.body) <> '' THEN btrim(NEW.body)
        ELSE '📎 Archivo'
      END,
      140
    )
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_dm_touch_conversation_on_message ON public.dm_messages;
CREATE TRIGGER tr_dm_touch_conversation_on_message
  AFTER INSERT ON public.dm_messages
  FOR EACH ROW
  EXECUTE PROCEDURE public.dm_touch_conversation_on_message();

COMMENT ON TABLE public.dm_conversations IS 'Chats privados GoPocket (direct / group)';
COMMENT ON TABLE public.dm_messages IS 'Mensajes de DM; body puede ir vacío si solo hay adjuntos';

-- ═══════════════════════════════════════════════════════════════════════════
-- RLS
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.dm_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_user_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dm_direct_peers ENABLE ROW LEVEL SECURITY;

-- conversaciones: miembros
CREATE POLICY dm_conv_select_member
  ON public.dm_conversations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.dm_conversation_members m
      WHERE m.conversation_id = dm_conversations.id AND m.user_id = auth.uid()
    )
  );

-- miembros: ver filas de conversaciones donde participo
CREATE POLICY dm_member_select_peer
  ON public.dm_conversation_members FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.dm_conversation_members m2
      WHERE m2.conversation_id = dm_conversation_members.conversation_id
        AND m2.user_id = auth.uid()
    )
  );

-- actualizar solo mi fila (p. ej. last_read_at)
CREATE POLICY dm_member_update_own
  ON public.dm_conversation_members FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- mensajes: leer si soy miembro
CREATE POLICY dm_msg_select_member
  ON public.dm_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.dm_conversation_members m
      WHERE m.conversation_id = dm_messages.conversation_id AND m.user_id = auth.uid()
    )
  );

-- insertar como remitente y miembro (Realtime / cliente opcional)
CREATE POLICY dm_msg_insert_self
  ON public.dm_messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.dm_conversation_members m
      WHERE m.conversation_id = dm_messages.conversation_id AND m.user_id = auth.uid()
    )
  );

-- adjuntos: leer si puedo leer el mensaje
CREATE POLICY dm_att_select_member
  ON public.dm_message_attachments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.dm_messages msg
      JOIN public.dm_conversation_members m ON m.conversation_id = msg.conversation_id
      WHERE msg.id = dm_message_attachments.message_id AND m.user_id = auth.uid()
    )
  );

-- presencia: yo o alguien con quien comparto conversación
CREATE POLICY dm_presence_select
  ON public.dm_user_presence FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.dm_conversation_members m1
      JOIN public.dm_conversation_members m2
        ON m1.conversation_id = m2.conversation_id AND m1.user_id <> m2.user_id
      WHERE m1.user_id = auth.uid() AND m2.user_id = dm_user_presence.user_id
    )
  );

CREATE POLICY dm_presence_insert_self
  ON public.dm_user_presence FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY dm_presence_update_self
  ON public.dm_user_presence FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- dm_direct_peers: sin acceso desde PostgREST (solo service_role)
-- (RLS sin políticas = denegado para roles con RLS)

-- ═══════════════════════════════════════════════════════════════════════════
-- Realtime: nuevos mensajes
-- ═══════════════════════════════════════════════════════════════════════════

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_rel pr
    JOIN pg_class c ON c.oid = pr.prrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pr.prpubid = (SELECT oid FROM pg_publication WHERE pubname = 'supabase_realtime')
      AND n.nspname = 'public'
      AND c.relname = 'dm_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.dm_messages;
  END IF;
END
$migration$;

NOTIFY pgrst, 'reload schema';
