import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { applyVideoFileReaction, buildVideoFileReactionCounts } from '@/lib/storage/videoFileReactions';

export const dynamic = 'force-dynamic';

/**
 * GET — compat: like_count = reacciones "smile", liked_by_me = mi reacción es smile
 * POST — compat: alterna solo "smile" (misma lógica que POST /reaction con smile)
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    try {
        const { fileId } = await ctx.params;
        const id = String(fileId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

        let userId: string | null = null;
        try {
            const auth = await requireAuth(req);
            userId = auth.effectiveUserId;
        } catch (e) {
            if (!(e instanceof UnauthorizedError)) throw e;
        }

        const admin = supabaseLiveDataAdmin();

        const { data: file, error: fErr } = await admin
            .from('user_video_files')
            .select('id, user_id, like_count')
            .eq('id', id)
            .maybeSingle();

        if (fErr || !file) {
            return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
        }

        const { data: rows, error: rErr } = await admin
            .from('user_video_file_reactions')
            .select('reaction')
            .eq('file_id', id);
        if (rErr) {
            console.error('[storage/video/like GET]', rErr);
            return NextResponse.json({ error: 'Error interno' }, { status: 500 });
        }

        const { smile_count } = buildVideoFileReactionCounts(rows || []);

        let liked_by_me = false;
        if (userId) {
            const { data: mine } = await admin
                .from('user_video_file_reactions')
                .select('reaction')
                .eq('file_id', id)
                .eq('user_id', userId)
                .maybeSingle();
            liked_by_me = mine?.reaction === 'smile';
        }

        const like_count = smile_count;

        return NextResponse.json({
            like_count,
            liked_by_me,
            is_owner: userId ? file.user_id === userId : false,
        });
    } catch (e: unknown) {
        console.error('[storage/video/like GET]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    try {
        const { fileId } = await ctx.params;
        const id = String(fileId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const { data: file, error: fErr } = await admin
            .from('user_video_files')
            .select('id, user_id')
            .eq('id', id)
            .maybeSingle();

        if (fErr || !file) {
            return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
        }

        const result = await applyVideoFileReaction(admin, id, userId, 'smile');

        return NextResponse.json({
            ok: true,
            liked: result.my_reaction === 'smile',
            like_count: result.smile_count,
        });
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/like POST]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
