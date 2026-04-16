// Ejecuta la migración de emoji packs usando el cliente admin de Supabase
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://uswmgucdgmdvpyxowjwk.supabase.co';
const SERVICE_ROLE_KEY = 'sb_secret_VAqcIZVmznSNrvraQUUZ9Q_XiDEbe3x';

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Ejecutar via RPC si existe, si no usar el endpoint directo
async function runSQL(sql) {
  const { data, error } = await admin.rpc('exec_sql', { sql });
  if (error) throw error;
  return data;
}

// Verificar si la tabla ya existe
const { data: existing, error: checkErr } = await admin
  .from('user_owned_emoji_packs')
  .select('id')
  .limit(1);

if (!checkErr) {
  console.log('✅ La tabla user_owned_emoji_packs YA EXISTE. No se necesita migración.');
  process.exit(0);
}

console.log('Tabla no encontrada, creándola via Supabase Management API...');
console.log('Error al verificar:', checkErr.message);

// Usar el endpoint de Postgres directamente via fetch
const response = await fetch(
  `https://api.supabase.com/v1/projects/uswmgucdgmdvpyxowjwk/database/query`,
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({
      query: `
        CREATE TABLE IF NOT EXISTS public.user_owned_emoji_packs (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
            pack_id text NOT NULL,
            purchased_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE UNIQUE INDEX IF NOT EXISTS user_owned_emoji_packs_user_pack_uq
            ON public.user_owned_emoji_packs (user_id, pack_id);
        ALTER TABLE public.user_owned_emoji_packs ENABLE ROW LEVEL SECURITY;
      `
    })
  }
);

console.log('Management API status:', response.status);
const body = await response.text();
console.log('Body:', body.substring(0, 500));
