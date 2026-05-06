import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { ensureRewardsEnrollmentRow } from '@/lib/rewards/enrollment';
import { rewardsTryBindReferralFromAuth, syncRewardsForUser } from '@/lib/rewards/sync';

export const dynamic = 'force-dynamic';

async function getUserId(req: NextRequest): Promise<string | null> {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
    if (!token) return null;
    const { data, error } = await supabaseAdminAuth().auth.getUser(token);
    if (error || !data?.user?.id) return null;
    return String(data.user.id).toLowerCase();
}

export async function POST(req: NextRequest) {
    const userId = await getUserId(req);
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const db = supabaseAdminLive();
    const en = await ensureRewardsEnrollmentRow(db, userId);
    if (!en) {
        return NextResponse.json({ error: 'No se pudo crear tu ficha de recompensas (migración pendiente).' }, { status: 503 });
    }

    await rewardsTryBindReferralFromAuth(userId);

    const now = new Date().toISOString();
    const { error: upErr } = await db
        .from('user_rewards_enrollment')
        .update({
            participating: true,
            participating_at: en.participating_at ?? now,
            updated_at: now,
        })
        .eq('user_id', userId);

    if (upErr) {
        return NextResponse.json({ error: upErr.message }, { status: 500 });
    }

    await syncRewardsForUser(userId);
    return NextResponse.json({ ok: true, participating: true });
}
