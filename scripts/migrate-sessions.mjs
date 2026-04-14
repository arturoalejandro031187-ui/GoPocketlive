import { createClient } from '@supabase/supabase-js';
import { assertJwtLike, assertKeyMatchesSupabaseUrl, loadEnvLocal } from './env-loader.mjs';
import { upsertFlexible } from './migration-upsert-flex.mjs';
/**
 * Script de migración de sesiones (Historial)
 * Copia sesiones desde GoPocket Main hacia GoPocket Live Standalone.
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
    console.log('🚀 Iniciando migración de sesiones...');
    
    // 1. Obtener sesiones de la fuente (solo activos, programados y últimos 30 días de historia)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: sessions, error: fetchError } = await source
        .from('live_sessions')
        .select('*')
        .or(`status.in.(live,scheduled),created_at.gte.${thirtyDaysAgo.toISOString()}`);

    if (fetchError) {
        console.error('❌ Error al leer sesiones:', fetchError);
        return;
    }

    console.log(`📦 Encontradas ${sessions.length} sesiones. Insertando en destino...`);

    try {
        await upsertFlexible(target, 'live_sessions', sessions, {
            hintSqlPath: 'scripts/sql/live_all_common_columns.sql',
        });
        console.log('✅ Migración de sesiones completada.');
    } catch (upsertError) {
        console.error('❌ Error al insertar sesiones:', upsertError);
    }
}

migrate();
