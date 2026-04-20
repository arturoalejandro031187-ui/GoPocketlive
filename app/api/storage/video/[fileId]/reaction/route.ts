import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import {
    applyVideoFileReaction,
    buildVideoFileReactionCounts,
    type VideoFileReactionType,
} from '@/lib/storage/videoFileReactions';

export const dynamic = 'force-dynamic';

const ALLOWED = new Set<string>(['smile', 'dislike', 'heart']);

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
            .select('id, user_id')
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
            console.error('[storage/video/reaction GET]', rErr);
            return NextResponse.json({ error: 'Error interno' }, { status: 500 });
        }

        const counts = buildVideoFileReactionCounts(rows || []);

        let my_reaction: VideoFileReactionType | null = null;
        if (userId) {
            const { data: mine } = await admin
                .from('user_video_file_reactions')
                .select('reaction')
                .eq('file_id', id)
                .eq('user_id', userId)
                .maybeSingle();
            if (mine?.reaction && ALLOWED.has(mine.reaction)) {
                my_reaction = mine.reaction as VideoFileReactionType;
            }
        }

        return NextResponse.json({
            ...counts,
            my_reaction,
            is_owner: userId ? file.user_id === userId : false,
        });
    } catch (e: unknown) {
        console.error('[storage/video/reaction GET]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    try {
        const { fileId } = await ctx.params;
        const id = String(fileId || '').trim();
        if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 });

        const { reaction } = await req.json().catch(() => ({}));
        const normalized = String(reaction || '').trim().toLowerCase();
        if (!ALLOWED.has(normalized)) {
            return NextResponse.json({ error: 'Reacción no válida' }, { status: 400 });
        }

        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();

        const { data: file, error: fErr } = await admin
            .from('user_video_files')
            .select('id')
            .eq('id', id)
            .maybeSingle();

        if (fErr || !file) {
            return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
        }

        const result = await applyVideoFileReaction(
            admin,
            id,
            userId,
            normalized as VideoFileReactionType,
        );

        return NextResponse.json({ ok: true, ...result });
    } catch (e) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión.' }, { status: 401 });
        }
        console.error('[storage/video/reaction POST]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
