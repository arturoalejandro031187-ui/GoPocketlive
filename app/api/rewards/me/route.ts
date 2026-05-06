import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { buildRewardsMePayload, syncRewardsForUser } from '@/lib/rewards/sync';

export const dynamic = 'force-dynamic';

async function getUserId(req: NextRequest): Promise<string | null> {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
    if (!token) return null;
    const { data, error } = await supabaseAdminAuth().auth.getUser(token);
    if (error || !data?.user?.id) return null;
    return String(data.user.id).toLowerCase();
}

export async function GET(req: NextRequest) {
    const userId = await getUserId(req);
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    await syncRewardsForUser(userId);
    const payload = await buildRewardsMePayload(userId);
    if (!payload.ok) {
        return NextResponse.json(
            { error: 'El programa de recompensas no está disponible en la base de datos (ejecuta la migración SQL en Live).' },
            { status: 503 }
        );
    }
    return NextResponse.json(payload);
}
