import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/** Columnas `canal_cover_*` aún no creadas en esta instancia de Live (PATCH falla hasta migrar). */
function missingCanalCoverSchema(err: { message?: string } | null): boolean {
    const m = (err?.message || '').toLowerCase();
    if (!/canal_cover/.test(m)) return false;
    return /schema cache|could not find|does not exist|unknown column|pgrst/i.test(m);
}

// GET /api/social/canal-cover — lee canal_cover_* desde el proyecto Live
export async function GET(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const auth = supabaseAdminAuth();
    const { data: authData, error: authErr } = await auth.auth.getUser(token);
    if (authErr || !authData?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const live = supabaseAdminLive();
    // Importante: no usar .select('canal_cover_url', …) — si la migración no está aplicada, PostgREST devuelve error. Con `*` solo vienen las columnas que existen en la tabla.
    const { data, error } = await live.from('profiles').select('*').eq('id', authData.user.id).maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (!data) {
        return NextResponse.json({
            canal_cover_url: null,
            canal_cover_focal_x: 0.5,
            canal_cover_focal_y: 0.5,
            migration_pending: false,
        });
    }

    const row = data as Record<string, unknown>;
    const hasCols =
        'canal_cover_url' in row || 'canal_cover_focal_x' in row || 'canal_cover_focal_y' in row;

    let coverUrl = typeof row.canal_cover_url === 'string' ? row.canal_cover_url : null;
    let focalX = typeof row.canal_cover_focal_x === 'number' ? row.canal_cover_focal_x : 0.5;
    let focalY = typeof row.canal_cover_focal_y === 'number' ? row.canal_cover_focal_y : 0.5;
    let canalName = typeof row.canal_name === 'string' ? row.canal_name : null;
    let canalAvatar = typeof row.canal_avatar_url === 'string' ? row.canal_avatar_url : null;

    const { data: defCh, error: chReadErr } = await live
        .from('creator_channels')
        .select(
            'cover_url, cover_focal_x, cover_focal_y, display_name, avatar_url, subscription_mode, canal_subscription_benefits, canal_subscription_price_daily, canal_subscription_price_weekly, canal_subscription_price_monthly, canal_subscription_price_six_months',
        )
        .eq('owner_id', authData.user.id)
        .eq('is_default', true)
        .maybeSingle();

    if (!chReadErr && defCh) {
        const c = defCh as Record<string, unknown>;
        if (typeof c.cover_url === 'string' && c.cover_url.trim()) coverUrl = c.cover_url.trim();
        if (typeof c.cover_focal_x === 'number') focalX = c.cover_focal_x;
        if (typeof c.cover_focal_y === 'number') focalY = c.cover_focal_y;
        if (typeof c.display_name === 'string' && c.display_name.trim()) canalName = c.display_name.trim();
        if (typeof c.avatar_url === 'string' && c.avatar_url.trim()) canalAvatar = c.avatar_url.trim();
        row.subscription_mode = c.subscription_mode ?? row.subscription_mode;
        row.canal_subscription_benefits = c.canal_subscription_benefits ?? row.canal_subscription_benefits;
        row.canal_subscription_price_daily = c.canal_subscription_price_daily ?? row.canal_subscription_price_daily;
        row.canal_subscription_price_weekly = c.canal_subscription_price_weekly ?? row.canal_subscription_price_weekly;
        row.canal_subscription_price_monthly = c.canal_subscription_price_monthly ?? row.canal_subscription_price_monthly;
        row.canal_subscription_price_six_months = c.canal_subscription_price_six_months ?? row.canal_subscription_price_six_months;
    }

    return NextResponse.json({
        canal_cover_url: coverUrl,
        canal_cover_focal_x: focalX,
        canal_cover_focal_y: focalY,
        canal_name: canalName,
        canal_avatar_url: canalAvatar,
        // Suscripción del canal
        subscription_mode: typeof row.subscription_mode === 'string' ? row.subscription_mode : 'none',
        canal_subscription_benefits: typeof row.canal_subscription_benefits === 'string' ? row.canal_subscription_benefits : '',
        canal_subscription_price_daily: row.canal_subscription_price_daily ?? null,
        canal_subscription_price_weekly: row.canal_subscription_price_weekly ?? null,
        canal_subscription_price_monthly: row.canal_subscription_price_monthly ?? null,
        canal_subscription_price_six_months: row.canal_subscription_price_six_months ?? null,
        /** true si la tabla `profiles` en Live aún no tiene las columnas (ejecutar `npm run migrate:canal-cover` en el proyecto). */
        migration_pending: !hasCols,
    });
}

// PATCH /api/social/canal-cover — escribe en el proyecto Live
export async function PATCH(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const auth = supabaseAdminAuth();
    const { data: authData, error: authErr } = await auth.auth.getUser(token);
    if (authErr || !authData?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const coverUrl = typeof body?.canal_cover_url === 'string' ? body.canal_cover_url.trim() : '';

    let focalX: number | undefined;
    if (body.canal_cover_focal_x !== undefined && body.canal_cover_focal_x !== null && body.canal_cover_focal_x !== '') {
        const n = Number(body.canal_cover_focal_x);
        if (!Number.isFinite(n)) return NextResponse.json({ error: 'canal_cover_focal_x inválido' }, { status: 400 });
        focalX = Math.min(1, Math.max(0, n));
    }

    let focalY: number | undefined;
    if (body.canal_cover_focal_y !== undefined && body.canal_cover_focal_y !== null && body.canal_cover_focal_y !== '') {
        const n = Number(body.canal_cover_focal_y);
        if (!Number.isFinite(n)) return NextResponse.json({ error: 'canal_cover_focal_y inválido' }, { status: 400 });
        focalY = Math.min(1, Math.max(0, n));
    }

    const canalName = typeof body?.canal_name === 'string' ? body.canal_name.trim() : undefined;
    const canalAvatarUrl = typeof body?.canal_avatar_url === 'string' ? body.canal_avatar_url.trim() : undefined;

    if (!coverUrl && focalX === undefined && focalY === undefined && canalName === undefined && canalAvatarUrl === undefined) {
        return NextResponse.json({ error: 'Envía al menos un campo' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (coverUrl) updates.canal_cover_url = coverUrl;
    if (focalX !== undefined) updates.canal_cover_focal_x = focalX;
    if (focalY !== undefined) updates.canal_cover_focal_y = focalY;
    
    // Nuevos campos de identidad
    if (body.canal_name !== undefined) updates.canal_name = String(body.canal_name || '').trim().slice(0, 100);
    if (body.canal_avatar_url !== undefined) updates.canal_avatar_url = String(body.canal_avatar_url || '').trim();

    const live = supabaseAdminLive();
    const { error: liveErr } = await live.from('profiles').update(updates).eq('id', authData.user.id);
    if (liveErr) {
        if (missingCanalCoverSchema(liveErr)) {
            return NextResponse.json(
                {
                    error:
                        'La base de datos de GoPocket Live aún no tiene las columnas de portada del canal. Desde la carpeta del proyecto con `.env.production` (service role), ejecuta: npm run migrate:canal-cover',
                    code: 'CANAL_COVER_MIGRATION_PENDING',
                },
                { status: 503 },
            );
        }
        return NextResponse.json({ error: liveErr.message }, { status: 500 });
    }

    // Mirror Auth (best effort)
    try { await auth.from('profiles').update(updates).eq('id', authData.user.id); } catch { /* noop */ }

    // Multi-canal: la vista pública lee `creator_channels`; mantener el canal por defecto alineado con `profiles`.
    const chUpdates: Record<string, unknown> = {};
    if (coverUrl) chUpdates.cover_url = coverUrl;
    if (focalX !== undefined) chUpdates.cover_focal_x = focalX;
    if (focalY !== undefined) chUpdates.cover_focal_y = focalY;
    if (body.canal_name !== undefined) {
        const dn = String(body.canal_name || '').trim().slice(0, 120);
        chUpdates.display_name = dn || null;
    }
    if (body.canal_avatar_url !== undefined) {
        chUpdates.avatar_url = String(body.canal_avatar_url || '').trim() || null;
    }
    if (Object.keys(chUpdates).length > 0) {
        const { error: chErr } = await live
            .from('creator_channels')
            .update(chUpdates as any)
            .eq('owner_id', authData.user.id)
            .eq('is_default', true);
        if (chErr && !/relation|does not exist/i.test(chErr.message || '')) {
            console.warn('[canal-cover] sync creator_channels', chErr.message);
        }
    }

    return NextResponse.json({
        ok: true,
        ...(coverUrl ? { canal_cover_url: coverUrl } : {}),
        ...(focalX !== undefined ? { canal_cover_focal_x: focalX } : {}),
        ...(focalY !== undefined ? { canal_cover_focal_y: focalY } : {}),
    });
}
