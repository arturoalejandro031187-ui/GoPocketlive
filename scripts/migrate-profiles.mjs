import { createClient } from '@supabase/supabase-js';
import { assertJwtLike, assertKeyMatchesSupabaseUrl, loadEnvLocal } from './env-loader.mjs';
import { upsertFlexible } from './migration-upsert-flex.mjs';
/**
 * Script de migración de perfiles (Espejo inicial)
 * Copia los perfiles desde GoPocket Main hacia GoPocket Live Standalone.
 */

loadEnvLocal();

const SOURCE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SOURCE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const TARGET_URL = process.env.SUPABASE_URL_LIVE || process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE;
const TARGET_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE;

if (!SOURCE_URL || !TARGET_URL || !SOURCE_KEY || !TARGET_KEY) {
    console.error('❌ Error: faltan variables requeridas (SOURCE/TARGET URL + SERVICE_ROLE_KEYs)');
    process.exit(1);
}

try {
    assertJwtLike('SUPABASE_SERVICE_ROLE_KEY', SOURCE_KEY);
    assertJwtLike('SUPABASE_SERVICE_ROLE_KEY_LIVE', TARGET_KEY);
    assertKeyMatchesSupabaseUrl('SUPABASE_SERVICE_ROLE_KEY', SOURCE_KEY, SOURCE_URL, 'SUPABASE_URL');
    assertKeyMatchesSupabaseUrl('SUPABASE_SERVICE_ROLE_KEY_LIVE', TARGET_KEY, TARGET_URL, 'SUPABASE_URL_LIVE');
} catch (error) {
    console.error(`❌ ${error.message}`);
    process.exit(1);
}

const source = createClient(SOURCE_URL, SOURCE_KEY);
const target = createClient(TARGET_URL, TARGET_KEY);

async function migrate() {
    console.log('🚀 Iniciando migración de perfiles...');
    
    // 1. Obtener perfiles de la fuente
    const { data: profiles, error: fetchError } = await source
        .from('profiles')
        .select('*');

    if (fetchError) {
        console.error('❌ Error al leer perfiles:', fetchError);
        return;
    }

    console.log(`📦 Encontrados ${profiles.length} perfiles. Insertando en destino...`);

    const rows = profiles.map((p) => ({
        ...p,
        store_name: p.store_name ?? p.full_name ?? 'Streamer',
        updated_at: new Date().toISOString(),
    }));

    try {
        await upsertFlexible(target, 'profiles', rows, {
            hintSqlPath: 'scripts/sql/live_all_common_columns.sql',
        });
        console.log('✅ Migración de perfiles completada con éxito.');
    } catch (upsertError) {
        console.error('❌ Error al insertar perfiles:', upsertError);
    }
}

migrate();
