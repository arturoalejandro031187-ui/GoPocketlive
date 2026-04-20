// scripts/migrate-canal-identity.mjs
// Ejecuta: node scripts/migrate-canal-identity.mjs
// Agrega las columnas canal_name y canal_avatar_url a profiles para branding de canal.

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Carga las variables de .env.production
try { dotenv.config({ path: resolve(__dirname, '../.env.production') }); } catch {}
try { dotenv.config({ path: resolve(__dirname, '../.env.local'), override: false }); } catch {}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
    console.error('❌ Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.');
    process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

const sql = `
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS canal_name       TEXT,
    ADD COLUMN IF NOT EXISTS canal_avatar_url  TEXT;

COMMENT ON COLUMN public.profiles.canal_name       IS 'Nombre público del canal de videos (Marca). Por defecto caerá a nickname o full_name.';
COMMENT ON COLUMN public.profiles.canal_avatar_url  IS 'Foto de perfil / Logo exclusivo del canal de videos.';
`;

console.log('🚀 Ejecutando migración de identidad (Brand Identity) en:', url);

// Intentar vía rpc exec_sql
let { error } = await supabase.rpc('exec_sql', { sql });
if (error && error.message === 'RPC not found') {
    // Intento de captura de error si no existe el RPC
    error = { message: 'RPC not found' };
}

if (error) {
    console.warn('⚠️  exec_sql falló, avisando al usuario para ejecución manual.');
    console.log('\nPor favor, ejecuta este SQL en el SQL Editor de tu Supabase Dashboard para completar la subida a producción:\n');
    console.log('------------------------------------------------------------');
    console.log(sql);
    console.log('------------------------------------------------------------');
} else {
    console.log('✅ Migración de identidad aplicada exitosamente.');
}
