import { AccessToken } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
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
    // NOTE: La identidad incluye el room para permitir múltiples salas simultáneas
    // sin que LiveKit expulse al mismo usuario de una sala al conectarse a otra.
    let identity: string;

    if (isHost) {
        try {
            const auth = await requireAuth(req);
            // Identidad única por sala: host-{userId}-{room-shortcode}
            // Esto permite que el mismo usuario sea host de varias salas a la vez.
            const shortRoom = room.slice(-8);
            identity = `${auth.userId}-${shortRoom}`;
        } catch {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
    } else {
        try {
            const auth = await requireAuth(req);
            // Viewer: viewer-{userId}-{room-shortcode} evita colisiones entre salas
            const shortRoom = room.slice(-8);
            identity = `viewer-${auth.userId}-${shortRoom}`;
        } catch {
            identity = `anon-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
        }
    }
    
    // ── MIRRORING TO STANDALONE PROJECT (The Architect) ─────────────────────
    // Sincroniza al usuario con la base de datos de Live solo si no es anónimo.
    if (identity && !identity.startsWith('anon-')) {
        try {
            const adminLive = supabaseLiveDataAdmin();
            const authCentral = supabaseAuthAdmin();
            // Extraer el userId real (sin el sufijo de room)
            const rawIdentity = isHost ? identity : identity.replace('viewer-', '');
            // El userId original es la identidad sin el sufijo de 8 chars del room
            const realUserId = rawIdentity.includes('-') && rawIdentity.length > 36
                ? rawIdentity.slice(0, 36)  // UUID estándar de 36 chars
                : rawIdentity;

            // Usuarios viven en Auth del proyecto principal; Live solo espeja filas en profiles/wallets
            const { data: { user: authUser } } = await authCentral.auth.admin.getUserById(realUserId);
            if (authUser) {
                const meta = authUser.user_metadata as Record<string, unknown> | undefined;
                const nick = meta?.nickname;
                await adminLive.from('profiles').upsert({
                    id: realUserId,
                    email: authUser.email,
                    full_name: authUser.user_metadata?.full_name || authUser.user_metadata?.name || '',
                    nickname: typeof nick === 'string' ? nick : null,
                    username: authUser.user_metadata?.username || authUser.email?.split('@')[0],
                    updated_at: new Date().toISOString()
                }, { onConflict: 'id' });
                
                await adminLive.from('wallets').upsert({
                    user_id: realUserId,
                    currency: 'MXN'
                }, { onConflict: 'user_id', ignoreDuplicates: true });
            }
        } catch (mirrorErr) {
            console.error('[Mirroring Error] Non-critical:', mirrorErr);
        }
    }
    // ────────────────────────────────────────────────────────────────────────

    // Determine event type
    const meetingTypes = ['masterclass', 'curso', 'servicio', 'despacho'];
    /** Solo estas exigen approve_voice en live_access para publicar A/V (servicio/despacho siguen abiertos). */
    const voiceGatedMeetingTypes = ['masterclass', 'curso'];
    let isMeetingType = false;
    let isVoiceGatedMeeting = false;
    let isConcert = false;
    let isSpeaker = false;
    /** Mic/cam en masterclass/curso solo con live_access = speaker. */
    let meetingViewerCanPublish = false;
    let session: any = null;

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
            isVoiceGatedMeeting = voiceGatedMeetingTypes.includes(session.event_type);
            isConcert = session.event_type === 'concierto';

            // ═══════════════════════════════════════════════════════════════
            // ACCESS CONTROL GATING — Server-side host verification
            // ═══════════════════════════════════════════════════════════════
            const accessType = session.access_type;

            let userId: string | null = null;
            try {
                const auth = await requireAuth(req);
                userId = auth.userId;
            } catch {
                // Not authenticated
            }

            if (userId) {
                const isActualHost = userId === session.host_id;

                // Check live_access for permissions (or speakers)
                const { data: accessRecord } = await supabase
                    .from('live_access')
                    .select('status')
                    .eq('session_id', room)
                    .eq('user_id', userId)
                    .maybeSingle();

                // Compat: sesiones públicas no-reunión — `approved` / `speaker` en live_access.
                isSpeaker =
                    session.access_type === 'public' &&
                    !isVoiceGatedMeeting &&
                    (accessRecord?.status === 'approved' || accessRecord?.status === 'speaker');

                if (isVoiceGatedMeeting && !isActualHost) {
                    meetingViewerCanPublish = accessRecord?.status === 'speaker';
                }

                if (!isActualHost && accessType && accessType !== 'public') {
                    if (!accessRecord || accessRecord.status !== 'approved') {
                        return NextResponse.json({
                            error: accessType === 'code' ? 'Código de acceso requerido'
                                : accessType === 'invitation' ? 'Esta sesión es solo por invitación'
                                    : 'Esperando aprobación del anfitrión',
                            accessRequired: true,
                            accessType,
                            accessStatus: accessRecord?.status || 'none'
                        }, { status: 403 });
                    }
                }
            } else if (accessType && accessType !== 'public') {
                return NextResponse.json({
                    error: 'Debes iniciar sesión para acceder a esta reunión',
                    accessRequired: true,
                    accessType
                }, { status: 403 });
            }
        }
    }

    // ── Crear sala en LiveKit con max_participants=0 (sin límite) ─────────
    // FIRE & FORGET — no bloqueamos el token API esperando la respuesta de LiveKit.
    // En móviles con conexión lenta, el await podría tardar 5-30s y dejar al viewer
    // en pantalla de carga. Disparamos la creación en segundo plano y devolvemos el token de inmediato.
    void (async () => {
        try {
            const { RoomServiceClient } = await import('livekit-server-sdk');
            const svc = new RoomServiceClient(livekitUrl, apiKey, apiSecret);
            await Promise.race([
                svc.createRoom({ name: room, maxParticipants: 0, emptyTimeout: 5 * 60, departureTimeout: 30 }),
                new Promise((_, rej) => setTimeout(() => rej(new Error('createRoom timeout')), 3000)),
            ]);
        } catch {
            // Non-critical: el servidor puede ya tener la sala o no estar disponible.
        }
    })();


    const at = new AccessToken(apiKey, apiSecret, { 
        identity,
        ttl: 12 * 60 * 60, // 12 hours in seconds
    });


    const canPublish =
        isHost ||
        isConcert ||
        (isMeetingType &&
            !isHost &&
            (isVoiceGatedMeeting ? meetingViewerCanPublish : true)) ||
        (!isHost && !isMeetingType && !isConcert && isSpeaker);

    const grant: any = {
        roomJoin: true,
        room,
        canPublish,
        canSubscribe: true,
        /** Datos (chat, solicitudes lotería, reacciones…) sin dar permiso de publicar audio/vídeo */
        canPublishData: true,
    };

    at.addGrant(grant);

    const token = await at.toJwt();

    return NextResponse.json({ token, url: livekitUrl, isMeetingType });
}
