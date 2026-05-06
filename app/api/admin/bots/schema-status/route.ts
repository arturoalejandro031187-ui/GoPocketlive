import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { isMissingIsBotColumnError } from '@/lib/admin/botProfileGuard';
import { PROFILES_IS_BOT_MIGRATION_SQL } from '@/lib/admin/profilesIsBotMigrationSql';
import { liveProjectEnvHint } from '@/lib/admin/liveProjectEnvHint';

/**
 * Indica si `profiles.is_bot` ya existe (sin listar usuarios).
 * Staff con publicar-bots puede ver el SQL para pegarlo en Supabase.
 */
export async function GET(req: NextRequest) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_publicar_bots');
    if (auth instanceof NextResponse) return auth;

    const hint = liveProjectEnvHint();
    const db = supabaseAdminLive();
    const { error } = await db.from('profiles').select('is_bot').limit(1);
    if (error && isMissingIsBotColumnError(error)) {
        return NextResponse.json({
            is_bot_ready: false,
            message:
                'Falta la columna profiles.is_bot. Ejecútala en Supabase → SQL del mismo proyecto que indica el host de abajo (o usa «Aplicar migración» si el servidor tiene URI Postgres).',
            sql: PROFILES_IS_BOT_MIGRATION_SQL,
            ...hint,
        });
    }
    if (error) {
        return NextResponse.json({ error: error.message, ...hint }, { status: 500 });
    }
    return NextResponse.json({ is_bot_ready: true, ...hint });
}
