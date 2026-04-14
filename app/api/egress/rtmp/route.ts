import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

// POST: Start RTMP egress (simulcast) to an external platform
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();
        const { session_id, rtmp_url, destination_id } = body;

        if (!session_id || !rtmp_url) {
            return NextResponse.json({ error: 'session_id and rtmp_url required' }, { status: 400 });
        }

        // Verify caller is the host
        const { data: session } = await admin
            .from('live_sessions')
            .select('host_id, status')
            .eq('id', session_id)
            .maybeSingle();

        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'Solo el anfitrión puede iniciar simulcast' }, { status: 403 });
        }

        if (session.status !== 'live') {
            return NextResponse.json({ error: 'La sesión debe estar en vivo' }, { status: 400 });
        }

        // Use LiveKit Egress API to start RTMP output
        const livekitHost = (process.env.LIVEKIT_URL || '').replace('wss://', 'https://');
        const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
        const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();

        if (!livekitHost || !apiKey || !apiSecret) {
            return NextResponse.json({ error: 'LiveKit not configured' }, { status: 500 });
        }

        // Use livekit-server-sdk to create egress
        const { RoomCompositeEgressRequest, EncodedFileOutput, StreamOutput, StreamProtocol } = await import('livekit-server-sdk');
        const { EgressClient } = await import('livekit-server-sdk');

        const egressClient = new EgressClient(livekitHost, apiKey, apiSecret);

        // Start Room Composite Egress with RTMP output
        const output = new StreamOutput({
            protocol: StreamProtocol.RTMP,
            urls: [rtmp_url],
        });

        const egressInfo = await egressClient.startRoomCompositeEgress(session_id, {
            stream: output,
        });

        // Store egress ID for later stop
        const egressId = egressInfo.egressId;

        return NextResponse.json({
            ok: true,
            egress_id: egressId,
            destination_id,
        });
    } catch (e: any) {
        console.error('[Simulcast] Start error:', e);
        return NextResponse.json({ error: e.message || 'Error starting simulcast' }, { status: 500 });
    }
}

// DELETE: Stop an RTMP egress
export async function DELETE(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();
        const { session_id, destination_id } = body;

        if (!session_id) {
            return NextResponse.json({ error: 'session_id required' }, { status: 400 });
        }

        // Verify caller is the host
        const { data: session } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', session_id)
            .maybeSingle();

        if (!session || session.host_id !== auth.effectiveUserId) {
            return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
        }

        // Stop all RTMP egresses for this room
        const livekitHost = (process.env.LIVEKIT_URL || '').replace('wss://', 'https://');
        const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
        const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();

        const { EgressClient } = await import('livekit-server-sdk');
        const egressClient = new EgressClient(livekitHost, apiKey, apiSecret);

        // List active egresses for this room and stop them
        const egresses = await egressClient.listEgress({ roomName: session_id });
        for (const egress of egresses) {
            if (egress.egressId) {
                try {
                    await egressClient.stopEgress(egress.egressId);
                } catch { }
            }
        }

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        console.error('[Simulcast] Stop error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
