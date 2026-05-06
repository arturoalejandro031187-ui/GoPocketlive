import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { buildRewardsMePayload, syncRewardsForUser } from '@/lib/rewards/sync';

export const dynamic = 'force-dynamic';

// Niveles (mismos que el dashboard web)
const LEVELS = [
    { name: 'Bronce',   min: 0    },
    { name: 'Plata',    min: 500  },
    { name: 'Oro',      min: 1500 },
    { name: 'Platino',  min: 3000 },
    { name: 'Diamante', min: 6000 },
] as const;

function resolveLevel(pts: number) {
    let level = LEVELS[0]!;
    for (const l of LEVELS) {
        if (pts >= l.min) level = l;
        else break;
    }
    const idx = LEVELS.indexOf(level as any);
    const next = LEVELS[idx + 1] ?? null;
    return {
        level: level.name,
        next_level: next?.name ?? null,
        points_to_next: next ? next.min - pts : null,
    };
}

export async function GET(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const { data, error } = await supabaseAdminAuth().auth.getUser(token);
    if (error || !data?.user?.id) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const userId = String(data.user.id).toLowerCase();

    await syncRewardsForUser(userId);
    const payload = await buildRewardsMePayload(userId);

    if (!payload.ok) {
        return NextResponse.json(
            { error: 'El programa de recompensas aún no está activo. Aplica la migración SQL.' },
            { status: 503 }
        );
    }

    const pts = payload.enrollment.total_points ?? 0;
    const { level, next_level, points_to_next } = resolveLevel(pts);

    return NextResponse.json({
        points:           pts,
        level,
        next_level,
        points_to_next,
        referral_code:    payload.enrollment.referral_code ?? '',
        participating:    payload.enrollment.participating ?? false,
        participating_at: payload.enrollment.participating_at ?? null,
        // ── Retos (mismo array que /api/rewards/me) ──────────────────────
        challenges:       payload.challenges ?? [],
    });
}
