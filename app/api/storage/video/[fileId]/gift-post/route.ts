import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * GET /api/storage/video/:fileId/gift-post
 * Resuelve el `post_id` del muro que publicó este vídeo (misma URL en `social_posts.images`),
 * para poder usar PostGiftPanel / donación GoCoins como en el feed.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const { fileId } = await ctx.params;
        const id = String(fileId || '').trim();
        if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
            return NextResponse.json({ error: 'file_id inválido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const { data: file, error: fErr } = await admin
            .from('user_video_files')
            .select('id, user_id, public_url')
            .eq('id', id)
            .eq('user_id', userId)
            .maybeSingle();

        if (fErr || !file?.public_url) {
            return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
        }

        const url = String(file.public_url).trim();
        const { data: posts, error: pErr } = await admin
            .from('social_posts')
            .select('id, images, created_at')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(100);

        if (pErr) {
            console.error('[storage/video/gift-post]', pErr);
            return NextResponse.json({ error: 'No se pudo buscar la publicación' }, { status: 500 });
        }

        const match = (posts || []).find(
            (p: { id: string; images?: string[] | null }) =>
                Array.isArray(p.images) && p.images.some((img) => String(img).trim() === url),
        );

        return NextResponse.json({ post_id: match?.id ?? null });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/gift-post]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
