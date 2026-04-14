import { createClient } from '@supabase/supabase-js';
import { assertJwtLike, assertKeyMatchesSupabaseUrl, loadEnvLocal } from './env-loader.mjs';

loadEnvLocal();

function readEnv() {
    const sourceUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const sourceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const targetUrl = process.env.SUPABASE_URL_LIVE || process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE;
    const targetKey = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE;

    if (!sourceUrl || !targetUrl || !sourceKey || !targetKey) {
        throw new Error('Faltan variables requeridas: SOURCE/TARGET URL + SERVICE_ROLE_KEYs');
    }

    assertJwtLike('SUPABASE_SERVICE_ROLE_KEY', sourceKey);
    assertJwtLike('SUPABASE_SERVICE_ROLE_KEY_LIVE', targetKey);
    assertKeyMatchesSupabaseUrl('SUPABASE_SERVICE_ROLE_KEY', sourceKey, sourceUrl, 'SUPABASE_URL');
    assertKeyMatchesSupabaseUrl('SUPABASE_SERVICE_ROLE_KEY_LIVE', targetKey, targetUrl, 'SUPABASE_URL_LIVE');

    return { sourceUrl, sourceKey, targetUrl, targetKey };
}

async function test(name, url, key) {
    console.log(`🔍 testing ${name}...`);
    try {
        const client = createClient(url, key);
        const { data, error } = await client.from('profiles').select('id').limit(1);
        if (error) throw error;
        console.log(`✅ ${name} OK:`, data);
    } catch (e) {
        console.error(`❌ ${name} FAIL:`, e.message);
    }
}

async function run() {
    try {
        const { sourceUrl, sourceKey, targetUrl, targetKey } = readEnv();
        await test('SOURCE', sourceUrl, sourceKey);
        await test('TARGET', targetUrl, targetKey);
    } catch (error) {
        console.error(`❌ Config inválida: ${error.message}`);
        process.exit(1);
    }
}

run();
