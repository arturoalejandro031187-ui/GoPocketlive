import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST /api/live/ingress (STANDALONE)
 * Genera credenciales RTMP para streaming vía OBS.
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const { session_id } = await req.json();

        if (!session_id) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }

        const adminLive = supabaseAdminLive();
        const { data: session, error: sessionError } = await adminLive
            .from('live_sessions')
            .select('id, host_id, title')
            .eq('id', session_id)
            .eq('host_id', auth.userId)
            .single();

        if (sessionError || !session) {
            return NextResponse.json({ error: 'Sesión no encontrada en Live DB' }, { status: 404 });
        }

        const rtmpUrl = 'rtmp://stream.gopocket.com.mx/live';
        const streamKey = session_id;
        const hlsUrl = `https://livekit.gopocket.com.mx/hls/${session_id}.m3u8`;

        await adminLive
            .from('live_sessions')
            .update({
                broadcast_mode: 'obs',
                stream_key: streamKey,
            } as any)
            .eq('id', session_id);

        return NextResponse.json({
            rtmp_url: rtmpUrl,
            stream_key: streamKey,
            hls_url: hlsUrl,
            ingress_id: `mediamtx-${session_id}`,
        });
    } catch (err: any) {
        console.error('[Ingress Bridge] Error:', err);
        return NextResponse.json({ error: err.message || 'Error al configurar ingress' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    try {
        await requireAuth(req);
        return NextResponse.json({ ok: true });
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
