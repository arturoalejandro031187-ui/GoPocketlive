import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { fetchGocoinBalance } from '@/lib/gocoins/balance';

export const dynamic = 'force-dynamic';

/** GET /api/wallet/gocoins — saldo GoCoins (monedero interno). */
export async function GET(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseLiveDataAdmin();
        const balance = await fetchGocoinBalance(admin, auth.effectiveUserId);
        return NextResponse.json({ ok: true, balance });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 });
    }
}
