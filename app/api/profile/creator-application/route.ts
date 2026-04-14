import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { canSubmitCreatorApplication, type ProfileLike } from '@/lib/creator/applicationRequirements';
import { mergeLiveAuthProfiles } from '@/lib/creator/mergeProfileRows';

export const dynamic = 'force-dynamic';

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const { data: { user } } = await supabaseAdminAuth().auth.getUser(token);
    return user;
}

/** POST — enviar solicitud de creador (tras cumplir requisitos en perfil) */
export async function POST(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAd = supabaseAdminAuth();
        const live = supabaseAdminLive();

        const [{ data: authRow }, { data: liveRow }] = await Promise.all([
            authAd.from('profiles').select('*').eq('id', user.id).maybeSingle(),
            live.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        ]);

        const mergedObj = mergeLiveAuthProfiles(
            liveRow as Record<string, unknown> | null,
            authRow as Record<string, unknown> | null
        );
        const merged = mergedObj as ProfileLike;
        merged.creator_application_status =
            (liveRow as { creator_application_status?: string } | null)?.creator_application_status ??
            (authRow as { creator_application_status?: string } | null)?.creator_application_status ??
            merged.creator_application_status;

        const gate = canSubmitCreatorApplication(merged, merged.creator_application_status);
        if (!gate.ok) {
            return NextResponse.json({ error: gate.reason || 'No se puede enviar' }, { status: 400 });
        }

        const now = new Date().toISOString();
        const patch = {
            creator_application_status: 'pending',
            creator_application_submitted_at: now,
            creator_application_admin_note: null,
            updated_at: now,
        };

        await authAd.from('profiles').update(patch).eq('id', user.id);
        const { error } = await live.from('profiles').update(patch).eq('id', user.id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}
