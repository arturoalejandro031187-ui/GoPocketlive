import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { isMissingIsBotColumnError } from '@/lib/admin/botProfileGuard';
import { liveProjectEnvHint } from '@/lib/admin/liveProjectEnvHint';

export async function GET(req: NextRequest) {
    try {
        const auth = await requireGlobalOrStaffMenuApi(req, 'admin_publicar_bots');
        if (auth instanceof NextResponse) return auth;

        const { searchParams } = new URL(req.url);
        const raw = (searchParams.get('q') || '').trim().slice(0, 120);
        /** Evita romper el filtro `.or()` de PostgREST (comas, wildcards, etc.). */
        const safeTerm = raw.replace(/[%*,()]/g, ' ').replace(/\s+/g, ' ').trim();

        /**
         * Solo cuentas con `profiles.is_bot = true` (marcadas en BD). No se mezclan usuarios reales.
         */
        let dbQuery = supabaseAdminLive()
            .from('profiles')
            .select('id, full_name, nickname, avatar_url, is_bot')
            .eq('is_bot', true)
            .order('updated_at', { ascending: false })
            .limit(100);

        if (safeTerm.length > 0) {
            const p = `%${safeTerm}%`;
            dbQuery = dbQuery.or(`nickname.ilike.${p},full_name.ilike.${p}`);
        }

        const { data: users, error } = await dbQuery;

        if (error) {
            if (isMissingIsBotColumnError(error)) {
                return NextResponse.json(
                    {
                        error:
                            'Falta la columna profiles.is_bot. Aplica la migración supabase/migrations/20260501120000_profiles_is_bot.sql y marca cada bot con UPDATE profiles SET is_bot = true WHERE id = [uuid del bot];',
                        users: [],
                        ...liveProjectEnvHint(),
                    },
                    { status: 503 }
                );
            }
            throw error;
        }

        return NextResponse.json({ users: users || [] });
    } catch (err: any) {
        console.error('[Admin Bots API] Error fetching users:', err);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
