/** Misma lógica que supabase/migrations/20260501120000_profiles_is_bot.sql (idempotente). */
export const PROFILES_IS_BOT_MIGRATION_SQL = `
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_bot boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.profiles.is_bot IS
    'Si true, la cuenta puede usarse desde /dashboard/admin/publicar-bots (listado y publicar en su nombre).';

CREATE INDEX IF NOT EXISTS profiles_is_bot_true_idx ON public.profiles (updated_at DESC) WHERE is_bot = true;
`.trim();
