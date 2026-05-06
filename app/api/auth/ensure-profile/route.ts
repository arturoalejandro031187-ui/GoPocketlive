import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { ensureUserProfilesInAuthAndLive } from '@/lib/profile/ensureUserProfiles';
import { ensureRewardsEnrollmentRow } from '@/lib/rewards/enrollment';
import { rewardsTryBindReferralFromAuth } from '@/lib/rewards/sync';

/**
 * Garantiza fila `profiles` (Auth + Live) con nombre y nickname derivados del registro/OAuth.
 * Idempotente: no pisa nickname ni full_name que el usuario ya haya definido.
 */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '';
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAdminAuth();
        const { data: authData, error: authErr } = await authAdmin.auth.getUser(token);
        if (authErr || !authData?.user) {
            return NextResponse.json({ error: 'Sesión inválida' }, { status: 401 });
        }

        const result = await ensureUserProfilesInAuthAndLive(authData.user);
        if (!result.ok) {
            return NextResponse.json({ error: result.error }, { status: 500 });
        }

        try {
            const live = supabaseAdminLive();
            await ensureRewardsEnrollmentRow(live, authData.user.id);
            await rewardsTryBindReferralFromAuth(authData.user.id);
        } catch {
            /* migración rewards opcional */
        }

        return NextResponse.json({ ok: true, profile: result.profile, live_mirror_ok: result.liveOk });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
