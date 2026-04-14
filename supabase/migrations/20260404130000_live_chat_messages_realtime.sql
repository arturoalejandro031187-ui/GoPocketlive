-- Chat en vivo: notificar INSERT por Realtime (host + espectadores sin depender solo de polling).
-- Ejecutar en el proyecto Supabase Live si el chat no se sincroniza entre pestañas.

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_rel pr
    JOIN pg_class c ON c.oid = pr.prrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pr.prpubid = (SELECT oid FROM pg_publication WHERE pubname = 'supabase_realtime')
      AND n.nspname = 'public'
      AND c.relname = 'live_chat_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.live_chat_messages;
  END IF;
END
$migration$;

NOTIFY pgrst, 'reload schema';
