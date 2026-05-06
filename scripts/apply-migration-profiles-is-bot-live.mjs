/**
 * Aplica en la base Live la columna profiles.is_bot (panel publicar-bots).
 *
 * Variables (la primera que exista gana):
 *   DATABASE_URL_LIVE, SUPABASE_DB_URL_LIVE, DATABASE_URL
 *
 * Uso: npm run migrate:profiles-is-bot-live
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadEnvLocal } from './env-loader.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

loadEnvLocal();

const connectionString =
    process.env.DATABASE_URL_LIVE ||
    process.env.SUPABASE_DB_URL_LIVE ||
    process.env.DATABASE_URL;

if (!connectionString || !String(connectionString).trim().startsWith('postgres')) {
    console.error(
        [
            '❌ Falta una URI Postgres válida en .env.local.',
            '',
            'Supabase → Settings → Database → Connection string → URI:',
            '  DATABASE_URL_LIVE=postgresql://postgres...',
        ].join('\n')
    );
    process.exit(1);
}

const migrationPath = path.join(
    __dirname,
    '..',
    'supabase',
    'migrations',
    '20260501120000_profiles_is_bot.sql'
);

if (!fs.existsSync(migrationPath)) {
    console.error('❌ No se encuentra:', migrationPath);
    process.exit(1);
}

const sql = fs.readFileSync(migrationPath, 'utf8');

const client = new pg.Client({
    connectionString: String(connectionString).trim(),
    ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
});

async function main() {
    console.log('▶ Conectando a Postgres…');
    await client.connect();
    try {
        console.log('▶ Ejecutando', path.basename(migrationPath), '…');
        await client.query(sql);
        console.log('✅ Migración aplicada. Marca bots: UPDATE profiles SET is_bot = true WHERE id = \'uuid\';');
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error('❌ Error:', err.message);
    process.exit(1);
});
