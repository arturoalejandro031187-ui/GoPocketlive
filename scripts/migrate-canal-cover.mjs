// scripts/migrate-canal-cover.mjs
// Ejecuta: node scripts/migrate-canal-cover.mjs
// Agrega las columnas canal_cover_url, canal_cover_focal_x, canal_cover_focal_y a profiles.

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { readFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Carga las variables de .env.production o .env.local
try { dotenv.config({ path: resolve(__dirname, '../.env.production') }); } catch {}
try { dotenv.config({ path: resolve(__dirname, '../.env.local'), override: false }); } catch {}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
    console.error('❌ Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en las variables de entorno.');
    process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

const sql = `
ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS canal_cover_url     TEXT,
    ADD COLUMN IF NOT EXISTS canal_cover_focal_x NUMERIC(4,3) DEFAULT 0.5,
    ADD COLUMN IF NOT EXISTS canal_cover_focal_y NUMERIC(4,3) DEFAULT 0.5;

COMMENT ON COLUMN profiles.canal_cover_url     IS 'Portada exclusiva del Canal de Videos (almacén R2). Independiente del perfil social.';
COMMENT ON COLUMN profiles.canal_cover_focal_x IS '0 = izquierda, 0.5 = centro, 1 = derecha.';
COMMENT ON COLUMN profiles.canal_cover_focal_y IS '0 = arriba, 0.5 = centro, 1 = abajo.';
`;

console.log('🚀 Ejecutando migración canal_cover en:', url);
const { error } = await Promise.resolve(supabase.rpc('exec_sql', { sql })).catch(() => ({ data: null, error: { message: 'rpc exec_sql no disponible' } }));

if (error) {
    // Fallback: usar la API REST de Supabase Management si exec_sql no existe
    console.warn('⚠️  exec_sql no disponible, intentando vía Management API...');
    const projectRef = url.match(/https:\/\/([^.]+)\.supabase/)?.[1];
    if (!projectRef) { console.error('No se pudo extraer el project ref de la URL.'); process.exit(1); }

    const mgmtToken = process.env.SUPABASE_ACCESS_TOKEN;
    if (!mgmtToken) {
        console.error('❌ Necesitas SUPABASE_ACCESS_TOKEN (del panel de Supabase) para usar la Management API.');
        console.log('\nAlternativa manual: ejecuta este SQL en el SQL Editor de Supabase Dashboard:\n');
        console.log(sql);
        process.exit(1);
    }
    const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${mgmtToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: sql }),
    });
    const data = await res.json();
    if (!res.ok) { console.error('❌ Error:', data); process.exit(1); }
    console.log('✅ Migración aplicada exitosamente vía Management API.');
} else {
    console.log('✅ Migración aplicada exitosamente.');
}
