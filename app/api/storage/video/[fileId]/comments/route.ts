import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { mergeLiveAuthProfilesPreferNewest } from '@/lib/creator/mergeProfileRows';

export const dynamic = 'force-dynamic';

const PROFILE_FIELDS = 'id, full_name, nickname, avatar_url, avatar_ring_color' as const;

/**
 * GET — Obtener comentarios de un video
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

        const admin = supabaseAdminLive();

        const { data: comments, error: cErr } = await admin
            .from('user_video_file_comments')
            .select('*')
            .eq('file_id', id)
            .order('created_at', { ascending: true });

        if (cErr) {
            // Si la tabla no existe aún, devolvemos vacío para no romper la UI antes de la migración
            if (cErr.code === '42P01') return NextResponse.json({ comments: [] });
            return NextResponse.json({ error: cErr.message }, { status: 500 });
        }

        if (!comments || comments.length === 0) {
            return NextResponse.json({ comments: [] });
        }

        // Enriquecer con perfiles
        const userIds = [...new Set(comments.map((c) => c.user_id))];
        const authAdmin = supabaseAdminAuth();
        
        const [{ data: authRows }, { data: liveRows }] = await Promise.all([
            authAdmin.from('profiles').select(PROFILE_FIELDS).in('id', userIds),
            admin.from('profiles').select(PROFILE_FIELDS).in('id', userIds),
        ]);

        const authBy = Object.fromEntries((authRows || []).map((p: any) => [p.id, p]));
        const liveBy = Object.fromEntries((liveRows || []).map((p: any) => [p.id, p]));

        const commentIds = comments.map((c) => c.id);
        const { data: reactions } = await admin
            .from('user_video_file_comment_reactions')
            .select('comment_id, user_id, reaction')
            .in('comment_id', commentIds);

        const byComment = new Map<
            string,
            { smile_count: number; dislike_count: number; heart_count: number; my_reaction: string | null }
        >();
        for (const cid of commentIds) {
            byComment.set(cid, { smile_count: 0, dislike_count: 0, heart_count: 0, my_reaction: null });
        }
        for (const r of reactions || []) {
            const slot = byComment.get(r.comment_id);
            if (!slot) continue;
            if (r.reaction === 'smile') slot.smile_count += 1;
            else if (r.reaction === 'dislike') slot.dislike_count += 1;
            else if (r.reaction === 'heart') slot.heart_count += 1;
            if (userId && r.user_id === userId) slot.my_reaction = r.reaction;
        }

        const enriched = comments.map((c) => {
            const profile = mergeLiveAuthProfilesPreferNewest(liveBy[c.user_id], authBy[c.user_id]);
            const reaction = byComment.get(c.id) || {
                smile_count: 0,
                dislike_count: 0,
                heart_count: 0,
                my_reaction: null,
            };
            return { ...c, profiles: profile, ...reaction };
        });

        return NextResponse.json({ comments: enriched });
    } catch (e) {
        console.error('[video/comments GET]', e);
        return NextResponse.json({ error: 'Internal Error' }, { status: 500 });
    }
}

/**
 * POST — Añadir un comentario
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    try {
        const { fileId } = await ctx.params;
        const id = String(fileId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;

        const body = await req.json();
        const text = String(body?.text || '').trim();
        if (!text) return NextResponse.json({ error: 'Texto requerido' }, { status: 400 });

        const admin = supabaseAdminLive();

        const { data: newComment, error: insErr } = await admin
            .from('user_video_file_comments')
            .insert({
                file_id: id,
                user_id: userId,
                body: text,
            })
            .select('*')
            .single();

        if (insErr) {
            return NextResponse.json({ error: insErr.message }, { status: 500 });
        }

        // Devolver el comentario con el perfil del usuario (para optimismo en el front)
        const authAdmin = supabaseAdminAuth();
        const [{ data: authP }, { data: liveP }] = await Promise.all([
            authAdmin.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
            admin.from('profiles').select(PROFILE_FIELDS).eq('id', userId).maybeSingle(),
        ]);
        const profile = mergeLiveAuthProfilesPreferNewest(liveP, authP);

        return NextResponse.json({
            ok: true,
            comment: {
                ...newComment,
                profiles: profile,
                smile_count: 0,
                dislike_count: 0,
                heart_count: 0,
                my_reaction: null,
            },
        });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        console.error('[video/comments POST]', e);
        return NextResponse.json({ error: 'Internal Error' }, { status: 500 });
    }
}
