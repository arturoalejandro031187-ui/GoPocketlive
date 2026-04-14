/**
 * Prueba conexión al proyecto Supabase Live usando solo variables de entorno.
 * No guardar secretos en este archivo.
 *
 * Variables (en .env.local o entorno):
 *   SUPABASE_URL_LIVE o NEXT_PUBLIC_SUPABASE_URL_LIVE
 *   SUPABASE_SERVICE_ROLE_KEY_LIVE (JWT legacy) o SUPABASE_SECRET_KEY_LIVE (sb_secret_...)
 */
import { createClient } from '@supabase/supabase-js';
import {
  loadEnvLocal,
  assertKeyMatchesSupabaseUrl,
} from './env-loader.mjs';

loadEnvLocal();

const url = (
  process.env.SUPABASE_URL_LIVE ||
  process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE ||
  ''
).trim();

const key = (
  process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE ||
  process.env.SUPABASE_SECRET_KEY_LIVE ||
  ''
).trim();

function isJwtServiceKey(value) {
  return value.startsWith('eyJ') && value.split('.').length === 3;
}

async function test() {
  if (!url || !key) {
    console.error(
      '❌ Faltan variables. Define en .env.local:\n' +
        '  SUPABASE_URL_LIVE (o NEXT_PUBLIC_SUPABASE_URL_LIVE)\n' +
        '  SUPABASE_SERVICE_ROLE_KEY_LIVE o SUPABASE_SECRET_KEY_LIVE'
    );
    process.exit(1);
  }

  try {
    if (isJwtServiceKey(key)) {
      assertKeyMatchesSupabaseUrl(
        'SUPABASE_SERVICE_ROLE_KEY_LIVE',
        key,
        url,
        'SUPABASE_URL_LIVE'
      );
    }
  } catch (e) {
    console.error(`❌ Config: ${e.message}`);
    process.exit(1);
  }

  console.log('🧪 Probando conexión al proyecto Live (solo lectura profiles, limit 1)...\n');

  try {
    const client = createClient(url, key);
    const { data, error } = await client.from('profiles').select('id').limit(1);

    if (error) {
      console.error('❌ Error de Supabase:', error.message);
      process.exit(1);
    }

    console.log('✅ Conexión correcta. Clave aceptada por el proyecto.');
    console.log('   Filas devueltas:', Array.isArray(data) ? data.length : 0);
    console.log('   Resultado:', data);
    if (Array.isArray(data) && data.length === 0) {
      console.log(
        '\n💡 [] es normal si aún no migraste perfiles o la tabla está vacía.'
      );
    }
  } catch (e) {
    console.error('❌ Fallo de red o cliente:', e.message);
    process.exit(1);
  }
}

test();
