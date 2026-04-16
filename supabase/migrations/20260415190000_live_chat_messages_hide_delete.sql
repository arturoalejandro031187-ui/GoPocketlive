-- Moderación por mensaje: ocultar a espectadores / eliminar (soft delete)
ALTER TABLE public.live_chat_messages
  ADD COLUMN IF NOT EXISTS is_hidden boolean NOT NULL DEFAULT false;

ALTER TABLE public.live_chat_messages
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

COMMENT ON COLUMN public.live_chat_messages.is_hidden IS 'Si true, el mensaje no se muestra a espectadores (el host lo ve con aviso).';
COMMENT ON COLUMN public.live_chat_messages.deleted_at IS 'Soft delete: mensaje oculto para todos.';

NOTIFY pgrst, 'reload schema';
