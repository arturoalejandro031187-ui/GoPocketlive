import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { MirrorBridge } from '@/lib/bridge/mirror';
import { getPlan } from '@/lib/plans/limits';
import { deductLiveMinutes } from '@/lib/live/hours';
import { cleanupLiveSessionR2Assets } from '@/lib/live/cleanup-live-session-r2';

export type EndLiveSessionResult = {
    ok: true;
    status: 'ended' | 'already_ended';
    session_id: string;
};

/**
 * Cierra una sesión en DB, LiveKit y mirror marketplace (misma lógica que PATCH /api action=end).
 * Uso: rutas autenticadas con usuario y bridge servidor-a-servidor (BRIDGE_SECRET).
 */
export async function endLiveSessionServer(
    sessionId: string,
    broadcastSecs?: number
): Promise<EndLiveSessionResult> {
    const adminLive = supabaseAdminLive();

    const { data: session, error: fetchErr } = await adminLive
        .from('live_sessions')
        .select('*')
        .eq('id', sessionId)
        .single();

    if (fetchErr || !session) {
        const err = new Error('Sesión no encontrada') as Error & { status?: number };
        err.status = 404;
        throw err;
    }

    if (session.status === 'ended') {
        return { ok: true, status: 'already_ended', session_id: sessionId };
    }

    try {
        const livekitHost = (process.env.LIVEKIT_URL || '').replace('wss://', 'https://');
        const apiKey = process.env.LIVEKIT_API_KEY;
        const apiSecret = process.env.LIVEKIT_API_SECRET;

        if (livekitHost && apiKey && apiSecret) {
            const { RoomServiceClient } = await import('livekit-server-sdk');
            const roomClient = new RoomServiceClient(livekitHost, apiKey, apiSecret);
            await roomClient.deleteRoom(sessionId).catch(() => {});
        }
    } catch (e) {
        console.error('[endLiveSessionServer] LiveKit cleanup:', e);
    }

    const endedAt = new Date().toISOString();
    await adminLive
        .from('live_sessions')
        .update({
            status: 'ended',
            ended_at: endedAt,
        })
        .eq('id', sessionId);

    await MirrorBridge.endSession(sessionId);

    try {
        await cleanupLiveSessionR2Assets(sessionId);
    } catch (e) {
        console.error('[endLiveSessionServer] R2 cleanup:', e);
    }

    if (session.started_at && !session.is_platform) {
        try {
            const minutesUsed = Math.ceil((broadcastSecs || 0) / 60) || 1;
            const plan = await getPlan(session.host_id);
            await deductLiveMinutes(session.host_id, plan, minutesUsed);
        } catch (e) {
            console.error('[endLiveSessionServer] Hour deduction:', e);
        }
    }

    return { ok: true, status: 'ended', session_id: sessionId };
}
