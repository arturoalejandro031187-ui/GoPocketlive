import { NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { RoomServiceClient } from 'livekit-server-sdk';
import { endLiveSessionServer } from '@/lib/live/end-session-server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
    // Cron secrets authentication (Vercel cron sends an auth token)
    const cronSecret = process.env['CRON_SECRET'] || '';
    if (cronSecret) {
        const expectedBearer = `Bearer ${cronSecret.replace(/\r?\n|\r/g, '').trim()}`;
        const authHeader = req.headers.get('authorization') || '';
        if (authHeader !== expectedBearer) {
            return new NextResponse('Unauthorized', { status: 401 });
        }
    }

    try {
        const adminLive = supabaseLiveDataAdmin();
        const apiKey = process.env.LIVEKIT_API_KEY || '';
        const apiSecret = process.env.LIVEKIT_API_SECRET || '';
        const livekitUrl = (process.env.LIVEKIT_URL || '').replace('wss://', 'https://');

        if (!apiKey || !apiSecret || !livekitUrl) {
            return NextResponse.json({ error: 'LiveKit environment variables missing' }, { status: 500 });
        }

        const roomService = new RoomServiceClient(livekitUrl, apiKey, apiSecret);

        // 1. Get all active rooms from LiveKit
        const activeRooms = await roomService.listRooms();
        const activeRoomNames = new Set(activeRooms.map(r => r.name));

        // 2. Get all sessions currently marked "live" in Database
        // We only check sessions older than 3 minutes to avoid race conditions 
        // with newly created sessions that haven't connected to LiveKit yet.
        const threeMinsAgo = new Date(Date.now() - 3 * 60 * 1000).toISOString();
        
        const { data: dbSessions, error } = await adminLive
            .from('live_sessions')
            .select('id, started_at, host_offline_candidate, host_last_seen')
            .eq('status', 'live')
            .lte('started_at', threeMinsAgo);

        if (error) throw error;

        const results = [];
        for (const session of dbSessions || []) {
            // A session is a ghost if it's "live" in DB but LiveKit says the room does NOT exist
            const isGhost = !activeRoomNames.has(session.id);
            
            // Also end it if it's a candidate for offline and hasn't been seen in 10 minutes
            // even if the room exists (maybe host lost connection and viewers are still waiting)
            let isStale = false;
            if (session.host_offline_candidate && session.host_last_seen) {
                const tenMins = 10 * 60 * 1000;
                if (Date.now() - new Date(session.host_last_seen).getTime() > tenMins) {
                    isStale = true;
                }
            }

            if (isGhost || isStale) {
                console.log(`[Cron Cleanup] Ending ghost session: ${session.id} (ghost=${isGhost}, stale=${isStale})`);
                
                // Calculate broadcast_secs exactly as an end stream would
                let broadcastSecs = 0;
                if (session.started_at) {
                    // Try to be as accurate as possible: if we know they went offline, use that time.
                    const endBoundaryTime = session.host_last_seen 
                        ? new Date(session.host_last_seen).getTime() 
                        : Date.now();
                        
                    broadcastSecs = Math.floor((endBoundaryTime - new Date(session.started_at).getTime()) / 1000);
                }

                // Call the safe server end function
                const endResult = await endLiveSessionServer(session.id, Math.max(60, broadcastSecs));
                results.push({ id: session.id, status: 'ended', reason: isGhost ? 'no_livekit_room' : 'stale_host', result: endResult });
            }
        }

        return NextResponse.json({ ok: true, cleaned: results.length, details: results });
    } catch (err: any) {
        console.error('[Cron Cleanup Error]', err);
        return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
    }
}
