import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/** GET /api/emojis/owned — devuelve los pack_id que posee el usuario autenticado */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseLiveDataAdmin();

        const { data, error } = await admin
            .from('user_owned_emoji_packs')
            .select('pack_id')
            .eq('user_id', auth.effectiveUserId);

        if (error) throw error;

        return NextResponse.json({
            ok: true,
            pack_ids: (data || []).map((r: { pack_id: string }) => r.pack_id),
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ pack_ids: [] }, { status: 200 }); // no auth = no packs (silencioso)
        }
        console.error('[emojis/owned]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
