import { AccessToken } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const room = searchParams.get('room');
    const isHost = searchParams.get('host') === 'true';

    if (!room) {
        return NextResponse.json({ error: 'room parameter required' }, { status: 400 });
    }

    const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
    const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
    const livekitUrl = (process.env.LIVEKIT_URL || '').trim();

    if (!apiKey || !apiSecret || !livekitUrl) {
        return NextResponse.json({ error: 'LiveKit not configured' }, { status: 500 });
    }

    // For host: require auth — for viewer: allow anonymous
    let identity: string;
    let displayName: string | undefined;

    if (isHost) {
        try {
            const auth = await requireAuth(req);
            identity = auth.userId;
        } catch {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
    } else {
        // Try to get user identity — fall back to anonymous
        try {
            const auth = await requireAuth(req);
            identity = `viewer-${auth.userId}`;
        } catch {
            // Anonymous viewer
            identity = `anon-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
        }
    }

    // Determine if this is a meeting-type event (bidirectional video) or Concert
    const meetingTypes = ['masterclass', 'curso', 'servicio', 'despacho'];
    let isMeetingType = false;
    let isConcert = false;
    let session = null;

    if (room) {
        const supabase = supabaseLiveDataAdmin();
        const { data: sessionData } = await supabase
            .from('live_sessions')
            .select('event_type, host_id, access_type')
            .eq('id', room)
            .maybeSingle();

        session = sessionData;

        if (session) {
            isMeetingType = meetingTypes.includes(session.event_type);
            isConcert = session.event_type === 'concierto';

            // Access Control Gating (for private meetings)
            // Determine host status SERVER-SIDE (don't trust client param)
            const accessType = (session as any).access_type;
            if (accessType && accessType !== 'public') {
                let userId: string | null = null;
                try {
                    const auth = await requireAuth(req);
                    userId = auth.userId;
                } catch {
                    // Not authenticated — block access
                    return NextResponse.json({
                        error: 'Debes iniciar sesión para acceder a esta reunión',
                        accessRequired: true,
                        accessType
                    }, { status: 403 });
                }

                // Host always has access — check server-side
                const isActualHost = userId === session.host_id;
                if (!isActualHost) {
                    const { data: accessRecord } = await supabase
                        .from('live_access')
                        .select('status')
                        .eq('session_id', room)
                        .eq('user_id', userId)
                        .maybeSingle();

                    if (!accessRecord || accessRecord.status !== 'approved') {
                        return NextResponse.json({
                            error: accessType === 'code' ? 'Código de acceso requerido'
                                : accessType === 'invitation' ? 'Esta sesión es solo por invitación'
                                    : accessType === 'approval' ? 'Debes solicitar acceso y esperar la aprobación del anfitrión'
                                    : 'Esperando aprobación del anfitrión',
                            accessRequired: true,
                            accessType,
                            accessStatus: accessRecord?.status || 'none'
                        }, { status: 403 });
                    }
                }
            }
        }
    }

    const at = new AccessToken(apiKey, apiSecret, { 
        identity,
        ttl: '12h', // Token válido por 12 horas para transmisiones largas
    });

    // Multi-Angle / High Fidelity Audio Support
    // If it's a concert, we might want to boost audio bitrate
    const grant: any = {
        roomJoin: true,
        room,
        canPublish: isHost || isMeetingType || isConcert, // allow concerts to have secondary cameras
        canSubscribe: true,
        canPublishData: isHost || isMeetingType || isConcert,
    };

    at.addGrant(grant);

    const token = await at.toJwt();

    return NextResponse.json({ token, url: livekitUrl, isMeetingType });
}
