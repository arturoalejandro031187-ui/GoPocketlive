import { NextRequest, NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { incrementUserVideoStats } from '@/lib/storage/userVideoStatsServer';

export const dynamic = 'force-dynamic';

/**
 * POST /api/storage/video/:fileId/stats
 * body: { event: "view" | "play" }
 * Público: incrementa vistas o reproducciones (vídeos del almacén en canal o feed).
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
    try {
        const { fileId } = await ctx.params;
        const id = String(fileId || '').trim().toLowerCase();
        if (!/^[0-9a-f-]{36}$/.test(id)) {
            return NextResponse.json({ error: 'id inválido' }, { status: 400 });
        }

        const body = await req.json().catch(() => ({}));
        const ev = body?.event === 'play' ? 'play' : 'view';

        const admin = supabaseLiveDataAdmin();
        const result = await incrementUserVideoStats(admin, id, ev);
        if (!result.ok) {
            if (result.error === 'not_found') {
                return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
            }
            return NextResponse.json({ error: result.error }, { status: 500 });
        }

        return NextResponse.json({
            ok: true,
            view_count: result.view_count,
            play_count: result.play_count,
        });
    } catch (e: unknown) {
        console.error('[storage/video/stats POST]', e);
        return NextResponse.json({ error: 'Error interno' }, { status: 500 });
    }
}
