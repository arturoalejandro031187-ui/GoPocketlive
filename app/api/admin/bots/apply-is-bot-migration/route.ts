import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalAdminApi } from '@/lib/admin/requireGlobalAdminApi';
import { PROFILES_IS_BOT_MIGRATION_SQL } from '@/lib/admin/profilesIsBotMigrationSql';

/**
 * Aplica DDL `profiles.is_bot` vía conexión Postgres directa.
 * Solo administrador global. Requiere DATABASE_URL_LIVE, SUPABASE_DB_URL_LIVE o DATABASE_URL en el servidor (p. ej. Vercel).
 */
export async function POST(req: NextRequest) {
    const auth = await requireGlobalAdminApi(req);
    if (auth instanceof NextResponse) return auth;

    const connectionString = (
        process.env.DATABASE_URL_LIVE ||
        process.env.SUPABASE_DB_URL_LIVE ||
        process.env.DATABASE_URL ||
        ''
    ).trim();

    if (!connectionString.startsWith('postgres')) {
        return NextResponse.json(
            {
                ok: false,
                code: 'NO_DB_URI',
                message:
                    'No hay URI Postgres en el servidor. Añade DATABASE_URL_LIVE (cadena del proyecto Live en Supabase → Database) en Vercel, o ejecuta el SQL manualmente.',
                sql: PROFILES_IS_BOT_MIGRATION_SQL,
            },
            { status: 200 }
        );
    }

    try {
        const { default: pg } = await import('pg');
        const client = new pg.Client({
            connectionString,
            ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
        });
        await client.connect();
        try {
            await client.query(PROFILES_IS_BOT_MIGRATION_SQL);
        } finally {
            await client.end();
        }
        return NextResponse.json({ ok: true, message: 'Migración profiles.is_bot aplicada.' });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        console.error('[apply-is-bot-migration]', e);
        return NextResponse.json(
            {
                ok: false,
                code: 'EXEC_FAILED',
                message: msg,
                sql: PROFILES_IS_BOT_MIGRATION_SQL,
            },
            { status: 500 }
        );
    }
}
