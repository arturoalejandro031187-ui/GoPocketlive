import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { deleteUserCoverInR2IfOwned } from '@/lib/r2.service';

export const dynamic = 'force-dynamic';

// PATCH /api/social/profile-cover
// Body: { cover_url?: string, cover_focal_x?: number, cover_focal_y?: number } — al menos uno obligatorio.
// cover_focal_x: 0 = izquierda visible, 0.5 = centro, 1 = derecha.
// cover_focal_y: 0 = zona superior visible, 0.5 = centro, 1 = inferior.
export async function PATCH(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const admin = supabaseAdminAuth();
    const { data: authData, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !authData?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const coverUrl = typeof body?.cover_url === 'string' ? body.cover_url.trim() : '';

    let focalX: number | undefined;
    if (body.cover_focal_x !== undefined && body.cover_focal_x !== null && body.cover_focal_x !== '') {
        const n = Number(body.cover_focal_x);
        if (!Number.isFinite(n)) {
            return NextResponse.json({ error: 'cover_focal_x inválido' }, { status: 400 });
        }
        focalX = Math.min(1, Math.max(0, n));
    }

    let focalY: number | undefined;
    if (body.cover_focal_y !== undefined && body.cover_focal_y !== null && body.cover_focal_y !== '') {
        const n = Number(body.cover_focal_y);
        if (!Number.isFinite(n)) {
            return NextResponse.json({ error: 'cover_focal_y inválido' }, { status: 400 });
        }
        focalY = Math.min(1, Math.max(0, n));
    }

    if (!coverUrl && focalX === undefined && focalY === undefined) {
        return NextResponse.json(
            { error: 'Envía cover_url, cover_focal_x y/o cover_focal_y (0 = izquierda/arriba, 1 = derecha/abajo)' },
            { status: 400 }
        );
    }

    const { data: prevRow } = await admin.from('profiles').select('cover_url').eq('id', authData.user.id).maybeSingle();
    const oldCoverUrl = (prevRow?.cover_url as string | null) || null;

    const updates: Record<string, unknown> = {};
    if (coverUrl) updates.cover_url = coverUrl;
    if (focalX !== undefined) updates.cover_focal_x = focalX;
    if (focalY !== undefined) updates.cover_focal_y = focalY;

    const { error: authSaveErr } = await admin.from('profiles').update(updates).eq('id', authData.user.id);

    // Intentar espejo en proyecto Live (best effort).
    // Si falla aquí, no bloqueamos la operación principal.
    try {
        const live = supabaseAdminLive();
        await live.from('profiles').update(updates).eq('id', authData.user.id);
    } catch {
        // noop
    }

    if (authSaveErr) {
        return NextResponse.json({ error: authSaveErr.message }, { status: 500 });
    }

    if (coverUrl && oldCoverUrl && oldCoverUrl !== coverUrl) {
        await deleteUserCoverInR2IfOwned(authData.user.id, oldCoverUrl);
    }

    // Misma imagen que feed/perfil social en el canal principal (vista pública `/canal/...` por defecto).
    try {
        const live = supabaseAdminLive();
        const chUp: Record<string, unknown> = {};
        if (coverUrl) chUp.cover_url = coverUrl;
        if (focalX !== undefined) chUp.cover_focal_x = focalX;
        if (focalY !== undefined) chUp.cover_focal_y = focalY;
        if (Object.keys(chUp).length > 0) {
            await live
                .from('creator_channels')
                .update(chUp as any)
                .eq('owner_id', authData.user.id)
                .eq('is_default', true);
        }
    } catch {
        /* noop: tabla antigua sin multi-canal */
    }

    return NextResponse.json({
        ok: true,
        ...(coverUrl ? { cover_url: coverUrl } : {}),
        ...(focalX !== undefined ? { cover_focal_x: focalX } : {}),
        ...(focalY !== undefined ? { cover_focal_y: focalY } : {}),
    });
}

