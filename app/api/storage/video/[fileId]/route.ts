import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { deleteR2Keys, deleteWebpImageVariantKeysByBasePrefix, isR2Configured } from '@/lib/r2.service';

export const dynamic = 'force-dynamic';

/**
 * DELETE /api/storage/video/:fileId
 * Quita el registro y libera bytes de cuota; intenta borrar el objeto en R2.
 */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    try {
        const { fileId } = await ctx.params;
        const id = String(fileId || '').trim();
        if (!id) {
            return NextResponse.json({ error: 'Falta id' }, { status: 400 });
        }

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const { data: rpcResult, error: rpcErr } = await admin.rpc('storage_video_delete_file', {
            p_user_id: userId,
            p_file_id: id,
        });

        if (rpcErr) {
            console.error('[storage/video/delete] rpc', rpcErr);
            return NextResponse.json({ error: 'Error al eliminar' }, { status: 500 });
        }

        const row = rpcResult as { ok?: boolean; error?: string; r2_key?: string; thumbnail_r2_key?: string } | null;
        if (!row?.ok) {
            if (row?.error === 'not_found') {
                return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
            }
            return NextResponse.json({ error: 'No se pudo eliminar' }, { status: 400 });
        }

        if (isR2Configured() && row.thumbnail_r2_key) {
            try {
                await deleteWebpImageVariantKeysByBasePrefix(row.thumbnail_r2_key);
            } catch (e) {
                console.warn('[storage/video/delete] R2 thumbnail variants', e);
            }
        }

        if (isR2Configured() && row.r2_key) {
            try {
                await deleteR2Keys([row.r2_key]);
            } catch (e) {
                console.warn('[storage/video/delete] R2 delete', e);
            }
        }

        return NextResponse.json({ ok: true });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/delete]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
