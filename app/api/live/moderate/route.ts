import { RoomServiceClient } from 'livekit-server-sdk';
import { TrackSource } from '@livekit/protocol';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { createClient } from '@supabase/supabase-js';

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const supabase = createClient(url, serviceRoleKey);

export const dynamic = 'force-dynamic';

/**
 * POST /api/live/moderate
 * Permite al host silenciar (mute) o expulsar (kick) a un participante.
 * Body: { session_id, user_id (LiveKit identity), action: 'mute' | 'kick' }
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const body = await req.json();
        const session_id = body.session_id ?? body.room;
        const identity = body.user_id ?? body.identity;
        const action = body.action;

        if (!session_id || !identity) {
            return NextResponse.json(
                { error: 'session_id y user_id (identity) son requeridos' },
                { status: 400 }
            );
        }

        if (action !== 'mute' && action !== 'kick') {
            return NextResponse.json(
                { error: 'action debe ser "mute" o "kick"' },
                { status: 400 }
            );
        }

        const { data: session } = await supabase
            .from('live_sessions')
            .select('host_id')
            .eq('id', session_id)
            .maybeSingle();

        if (!session || session.host_id !== auth.userId) {
            return NextResponse.json(
                { error: 'Solo el organizador puede moderar participantes' },
                { status: 403 }
            );
        }

        const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
        const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
        const livekitUrl = (process.env.LIVEKIT_URL || '').trim();

        if (!apiKey || !apiSecret || !livekitUrl) {
            return NextResponse.json({ error: 'LiveKit no configurado' }, { status: 500 });
        }

        const roomService = new RoomServiceClient(livekitUrl, apiKey, apiSecret);
        const room = session_id;

        if (action === 'kick') {
            await roomService.removeParticipant(room, identity);
            return NextResponse.json({ ok: true, message: 'Participante expulsado' });
        }

        if (action === 'mute') {
            const participant = await roomService.getParticipant(room, identity);
            const micTracks =
                participant.tracks?.filter(
                    (t: { source?: number }) => t.source === TrackSource.MICROPHONE
                ) ?? [];
            for (const t of micTracks) {
                if (t.sid) await roomService.mutePublishedTrack(room, identity, t.sid, true);
            }
            if (micTracks.length === 0) {
                return NextResponse.json({
                    ok: true,
                    noop: true,
                    message: 'Sin micrófono publicado en este momento; no había audio que silenciar.',
                });
            }
            return NextResponse.json({ ok: true, message: 'Micrófono silenciado' });
        }

        return NextResponse.json({ error: 'Acción no soportada' }, { status: 400 });
    } catch (e: any) {
        console.error('[Moderate API] Error:', e);
        return NextResponse.json({ error: e.message || 'Error al moderar' }, { status: 500 });
    }
}
