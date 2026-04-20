import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { insertPersonalWallPostWithVideo } from '@/lib/social/insertPersonalWallPost';

export const dynamic = 'force-dynamic';

/**
 * POST /api/storage/video/publish
 * body: { file_id: string, body?: string }
 * Publica el vídeo en el muro personal como cualquier adjunto de post.
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();
        const body = await req.json().catch(() => ({}));
        const fileId = typeof body.file_id === 'string' ? body.file_id.trim() : '';
        const caption = typeof body.body === 'string' ? body.body.slice(0, 2000) : '';
        const rawVisibility = String((body as { visibility?: string }).visibility || 'public');
        const visibility = ['public', 'subscribers', 'private'].includes(rawVisibility) ? rawVisibility : 'public';

        if (!fileId) {
            return NextResponse.json({ error: 'Falta file_id' }, { status: 400 });
        }

        const { data: row, error } = await admin
            .from('user_video_files')
            .select('id, user_id, public_url, channel_id')
            .eq('id', fileId)
            .eq('user_id', userId)
            .maybeSingle();

        if (error || !row?.public_url) {
            return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
        }

        const { error: visErr } = await admin
            .from('user_video_files')
            .update({ visibility })
            .eq('id', fileId)
            .eq('user_id', userId);
        if (visErr) {
            console.error('[storage/video/publish] visibility', visErr);
            return NextResponse.json({ error: 'No se pudo actualizar la visibilidad' }, { status: 500 });
        }

        const ch = row && typeof (row as { channel_id?: string }).channel_id === 'string'
            ? (row as { channel_id: string }).channel_id
            : null;

        const post = await insertPersonalWallPostWithVideo({
            userId,
            body: caption.trim() || null,
            videoUrl: row.public_url,
            channelId: ch,
        });

        if (!post.ok) {
            return NextResponse.json({ error: post.error }, { status: 400 });
        }

        return NextResponse.json({
            ok: true,
            post_id: post.postId,
            public_url: row.public_url,
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/publish]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
