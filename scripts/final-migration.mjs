/**
 * Migración principal → Live (perfiles + sesiones recientes).
 * Configura todo en .env.local — no pegues secretos aquí.
 *
 * Source: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o SUPABASE_SECRET_KEY (sb_secret_...)
 * Target: SUPABASE_URL_LIVE, SUPABASE_SERVICE_ROLE_KEY_LIVE o SUPABASE_SECRET_KEY_LIVE
 */
import { createClient } from '@supabase/supabase-js';
import {
  loadEnvLocal,
  assertJwtLike,
  assertKeyMatchesSupabaseUrl,
} from './env-loader.mjs';
import { upsertFlexible } from './migration-upsert-flex.mjs';

const SQL_HINT = 'scripts/sql/live_all_common_columns.sql';

loadEnvLocal();

function isJwtServiceKey(value) {
  return value.startsWith('eyJ') && value.split('.').length === 3;
}

function getSource() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const keyJwt = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const keySecret = (process.env.SUPABASE_SECRET_KEY || '').trim();
  const key = keyJwt || keySecret;
  if (!url || !key) {
    throw new Error(
      'Faltan SUPABASE_URL (o NEXT_PUBLIC_SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY o SUPABASE_SECRET_KEY (principal)'
    );
  }
  if (isJwtServiceKey(key)) {
    assertJwtLike('SUPABASE_SERVICE_ROLE_KEY', key);
    assertKeyMatchesSupabaseUrl('SUPABASE_SERVICE_ROLE_KEY', key, url, 'SUPABASE_URL');
  }
  return createClient(url, key);
}

function getTarget() {
  const url = (
    process.env.SUPABASE_URL_LIVE ||
    process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE ||
    ''
  ).trim();
  const keyJwt = (process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE || '').trim();
  const keySecret = (process.env.SUPABASE_SECRET_KEY_LIVE || '').trim();
  const key = keyJwt || keySecret;
  if (!url || !key) {
    throw new Error(
      'Faltan SUPABASE_URL_LIVE y SUPABASE_SERVICE_ROLE_KEY_LIVE o SUPABASE_SECRET_KEY_LIVE'
    );
  }
  if (isJwtServiceKey(key)) {
    assertJwtLike('SUPABASE_SERVICE_ROLE_KEY_LIVE', key);
    assertKeyMatchesSupabaseUrl(
      'SUPABASE_SERVICE_ROLE_KEY_LIVE',
      key,
      url,
      'SUPABASE_URL_LIVE'
    );
  }
  return createClient(url, key);
}

console.log('🚀 Iniciando migración definitiva (Main → Live)...\n');

async function run() {
  const source = getSource();
  const target = getTarget();

  console.log('📡 Probando TARGET (lectura profiles)...');
  const { error: pError } = await target.from('profiles').select('id').limit(1);
  if (pError) {
    console.error('❌ TARGET:', pError.message);
    process.exit(1);
  }
  console.log('✅ TARGET OK (URL y clave coherentes).\n');

  console.log('📡 Probando SOURCE (lectura profiles)...');
  const { error: srcErr } = await source.from('profiles').select('id').limit(1);
  if (srcErr) {
    console.error('❌ SOURCE:', srcErr.message);
    console.error(
      '💡 Revisa en Supabase (proyecto principal) que SUPABASE_SERVICE_ROLE_KEY sea la service_role actual.'
    );
    process.exit(1);
  }
  console.log('✅ SOURCE OK.\n');

  console.log('👥 Migrando perfiles...');
  const { data: profiles, error: pGetError } = await source.from('profiles').select('*');
  if (pGetError) throw pGetError;

  const transformedProfiles = (profiles || []).map((p) => ({
    id: p.id,
    full_name: p.full_name,
    nickname: p.nickname,
    avatar_url: p.avatar_url,
    store_name: p.store_name || p.full_name || 'Streamer',
    is_admin: p.is_admin || false,
    updated_at: new Date().toISOString(),
  }));

  let pUpsertError = (
    await target.from('profiles').upsert(transformedProfiles)
  ).error;

  const missingIsAdmin =
    pUpsertError &&
    (String(pUpsertError.message).includes('is_admin') ||
      String(pUpsertError.message).includes('schema cache'));

  if (missingIsAdmin) {
    const withoutIsAdmin = transformedProfiles.map(
      ({ is_admin: _a, ...row }) => row
    );
    const retry = await target.from('profiles').upsert(withoutIsAdmin);
    pUpsertError = retry.error;
    if (!pUpsertError) {
      console.warn(
        '\n⚠️  Perfiles migrados SIN columna is_admin (reintento sin ese campo).\n' +
          '    1) En Supabase LIVE → SQL Editor ejecuta: scripts/sql/live_profiles_add_is_admin.sql\n' +
          '    2) Vuelve a correr esta migración para sincronizar is_admin.\n'
      );
    }
  }

  if (pUpsertError) {
    if (missingIsAdmin && pUpsertError) {
      console.error(
        '\n💡 Añade la columna en el proyecto LIVE y reintenta. SQL:\n' +
          '   scripts/sql/live_profiles_add_is_admin.sql\n'
      );
    }
    throw pUpsertError;
  }
  console.log(`✅ ${transformedProfiles.length} perfiles sincronizados.\n`);

  console.log('📺 Migrando sesiones (últimos 30 días + live/scheduled)...');
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: sessions, error: sGetError } = await source
    .from('live_sessions')
    .select('*')
    .or(`status.in.(live,scheduled),created_at.gte.${thirtyDaysAgo.toISOString()}`);
  if (sGetError) throw sGetError;

  if (sessions && sessions.length > 0) {
    await upsertFlexible(target, 'live_sessions', sessions, {
      hintSqlPath: SQL_HINT,
    });
    console.log(`✅ ${sessions.length} sesiones sincronizadas.\n`);
  } else {
    console.log('ℹ️ No hay sesiones recientes para migrar.\n');
  }

  console.log('✨ Migración completada.');
}

run().catch((err) => {
  console.error('❌ MIGRACIÓN FALLIDA:', err.message);
  process.exit(1);
});
