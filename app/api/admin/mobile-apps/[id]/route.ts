import { NextRequest, NextResponse } from 'next/server';
import { requireGlobalOrStaffMenuApi } from '@/lib/admin/requireGlobalAdminApi';
import { deleteApkObject } from '@/lib/mobileApkR2';

export const dynamic = 'force-dynamic';

type RouteCtx = { params: Promise<{ id: string }> };

/**
 * DELETE — Elimina una versión y el objeto en R2; si era la última, promueve la más reciente restante.
 */
export async function DELETE(req: NextRequest, ctx: RouteCtx) {
    const auth = await requireGlobalOrStaffMenuApi(req, 'admin_apps_movil');
    if (auth instanceof NextResponse) return auth;

    const { db } = auth;
    const { id } = await ctx.params;

    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
        return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const { data: row, error: fetchErr } = await db
        .from('mobile_app_releases')
        .select('id, storage_key, is_latest, platform')
        .eq('id', id)
        .maybeSingle();

    if (fetchErr) {
        return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }
    if (!row) {
        return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
    }

    try {
        await deleteApkObject(row.storage_key as string);
    } catch {
        // Continuar borrando el registro aunque R2 falle (objeto ya borrado, etc.)
    }

    const wasLatest = Boolean(row.is_latest);

    const { error: delErr } = await db.from('mobile_app_releases').delete().eq('id', id);
    if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
    }

    if (wasLatest && row.platform === 'android') {
        const { data: nextRow } = await db
            .from('mobile_app_releases')
            .select('id')
            .eq('platform', 'android')
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

        if (nextRow?.id) {
            await db.from('mobile_app_releases').update({ is_latest: true }).eq('id', nextRow.id);
        }
    }

    return NextResponse.json({ ok: true });
}
