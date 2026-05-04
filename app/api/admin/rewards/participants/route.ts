import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    try {
        await requireAdminForLiveData(req, { staffMenuKey: 'admin_recompensas' });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'No autorizado';
        const status = /No autorizado|Forbidden/i.test(msg) ? 403 : 401;
        return NextResponse.json({ error: msg }, { status });
    }

    const db = supabaseAdminLive();
    const limit = Math.min(200, Math.max(1, parseInt(new URL(req.url).searchParams.get('limit') || '80', 10) || 80));

    const { data: rows, error } = await db
        .from('user_rewards_enrollment')
        .select('user_id, participating, participating_at, referral_code, total_points, created_at')
        .eq('participating', true)
        .order('total_points', { ascending: false })
        .limit(limit);

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const ids = (rows || []).map((r: { user_id: string }) => r.user_id).filter(Boolean);
    const nickMap: Record<string, string | null> = {};
    if (ids.length) {
        const auth = supabaseAdminAuth();
        const { data: profs } = await auth.from('profiles').select('id, nickname').in('id', ids);
        for (const p of profs || []) {
            nickMap[String((p as { id: string }).id).toLowerCase()] = (p as { nickname: string | null }).nickname;
        }
    }

    return NextResponse.json({
        participants: (rows || []).map((r: Record<string, unknown>) => ({
            ...r,
            nickname: nickMap[String(r.user_id).toLowerCase()] ?? null,
        })),
    });
}
