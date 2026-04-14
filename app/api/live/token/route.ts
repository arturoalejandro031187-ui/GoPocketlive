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
    let identity: string;

    if (isHost) {
        try {
            const auth = await requireAuth(req);
            identity = auth.userId;
        } catch {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
    } else {
        try {
            const auth = await requireAuth(req);
            identity = `viewer-${auth.userId}`;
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
            const realUserId = isHost ? identity : identity.replace('viewer-', '');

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
    let isMeetingType = false;
    let isConcert = false;
    let isSpeaker = false;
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

                // Compat sin columna `role` en live_access:
                // en sesiones públicas, approved tras request_voice implica speaker.
                isSpeaker = session.access_type === 'public' && accessRecord?.status === 'approved';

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

    const at = new AccessToken(apiKey, apiSecret, { 
        identity,
        ttl: 12 * 60 * 60, // 12 hours in seconds
    });

    const canPublish = isHost || isMeetingType || isConcert || isSpeaker;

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
