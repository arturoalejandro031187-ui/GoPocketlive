import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { incrementUserVideoStats, resolveUserVideoFileIdByPublicUrl } from '@/lib/storage/userVideoStatsServer';

export const dynamic = 'force-dynamic';

/**
 * POST /api/storage/video/stats-by-url
 * body: { url: string, event: "view" | "play" }
 * Resuelve `user_video_files` por public_url y aplica el incremento.
 */
export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => ({}));
        const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
        const ev = body?.event === 'play' ? 'play' : 'view';
        if (!rawUrl) {
            return NextResponse.json({ error: 'Falta url' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();
        const resolved = await resolveUserVideoFileIdByPublicUrl(admin, rawUrl);
        if (!resolved) {
            return NextResponse.json({ error: 'not_found' }, { status: 404 });
        }

        const result = await incrementUserVideoStats(admin, resolved.id, ev);
        if (!result.ok) {
            return NextResponse.json({ error: result.error || 'increment_failed' }, { status: 500 });
        }

        return NextResponse.json({
            ok: true,
            file_id: resolved.id,
            view_count: result.view_count,
            play_count: result.play_count,
        });
    } catch (e: unknown) {
        console.error('[storage/video/stats-by-url POST]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
