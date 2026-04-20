import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

const ALLOWED = new Set(['smile', 'dislike', 'heart']);

function buildCounts(rows: Array<{ reaction: string }>) {
    let smile = 0;
    let dislike = 0;
    let heart = 0;
    for (const r of rows) {
        if (r.reaction === 'smile') smile += 1;
        else if (r.reaction === 'dislike') dislike += 1;
        else if (r.reaction === 'heart') heart += 1;
    }
    return { smile_count: smile, dislike_count: dislike, heart_count: heart };
}

export async function POST(
    req: NextRequest,
    ctx: { params: Promise<{ fileId: string; commentId: string }> },
) {
    try {
        const { fileId, commentId } = await ctx.params;
        const fid = String(fileId || '').trim();
        const cid = String(commentId || '').trim();
        if (!fid || !cid) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

        const { reaction } = await req.json().catch(() => ({}));
        const normalized = String(reaction || '').trim().toLowerCase();
        if (!ALLOWED.has(normalized)) {
            return NextResponse.json({ error: 'Reaccion invalida' }, { status: 400 });
        }

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseAdminLive();

        // Verificar que el comentario pertenezca al fileId solicitado.
        const { data: comment, error: commentErr } = await admin
            .from('user_video_file_comments')
            .select('id, file_id')
            .eq('id', cid)
            .maybeSingle();
        if (commentErr || !comment || comment.file_id !== fid) {
            return NextResponse.json({ error: 'Comentario no encontrado' }, { status: 404 });
        }

        const { data: existing } = await admin
            .from('user_video_file_comment_reactions')
            .select('id, reaction')
            .eq('comment_id', cid)
            .eq('user_id', userId)
            .maybeSingle();

        let myReaction: string | null = normalized;
        if (!existing) {
            const { error: insErr } = await admin.from('user_video_file_comment_reactions').insert({
                comment_id: cid,
                user_id: userId,
                reaction: normalized,
            });
            if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 });
        } else if (existing.reaction === normalized) {
            // Toggle OFF si pulsa la misma reaccion
            const { error: delErr } = await admin
                .from('user_video_file_comment_reactions')
                .delete()
                .eq('id', existing.id);
            if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 });
            myReaction = null;
        } else {
            // Cambia reaccion
            const { error: updErr } = await admin
                .from('user_video_file_comment_reactions')
                .update({ reaction: normalized })
                .eq('id', existing.id);
            if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });
        }

        const { data: allRows, error: countErr } = await admin
            .from('user_video_file_comment_reactions')
            .select('reaction')
            .eq('comment_id', cid);
        if (countErr) return NextResponse.json({ error: countErr.message }, { status: 500 });

        return NextResponse.json({
            ok: true,
            my_reaction: myReaction,
            ...buildCounts(allRows || []),
        });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        console.error('[video/comment reaction POST]', e);
        return NextResponse.json({ error: 'Internal Error' }, { status: 500 });
    }
}
