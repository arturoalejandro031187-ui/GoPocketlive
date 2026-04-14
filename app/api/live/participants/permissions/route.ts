import { RoomServiceClient } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

/**
 * POST /api/live/participants/permissions
 * Allows host to promote/demote participants (grant/revoke Mic/Cam publishing)
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const { room, identity, canPublish } = await req.json();

        if (!room || !identity) {
            return NextResponse.json({ error: 'room and identity are required' }, { status: 400 });
        }

        const admin = supabaseAdminLive();

        // Verify that the caller is the host of the room (Query Standalone DB)
        const { data: session } = await admin
            .from('live_sessions')
            .select('host_id')
            .eq('id', room)
            .maybeSingle();

        if (!session || session.host_id !== auth.userId) {
            return NextResponse.json({ error: 'Unauthorized: Only host can manage permissions' }, { status: 403 });
        }

        const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
        const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
        const livekitUrl = (process.env.LIVEKIT_URL || '').trim();

        if (!apiKey || !apiSecret || !livekitUrl) {
            return NextResponse.json({ error: 'LiveKit not configured' }, { status: 500 });
        }

        const roomService = new RoomServiceClient(livekitUrl, apiKey, apiSecret);

        // Update permissions for the target participant
        await roomService.updateParticipant(room, identity, undefined, {
            canPublish,
            canSubscribe: true,
            canPublishData: true,
        });

        return NextResponse.json({ ok: true, message: `Permission updated for ${identity}` });
    } catch (e: any) {
        console.error('[Permissions API] Error:', e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
